import { getAdsSummary, businessProvider, socialProvider } from "@/lib/providers";
import { presetRange } from "@/lib/dateRange";
import { AdPlatform, SocialPlatform } from "@/lib/types";
import { generateAdCopy } from "@/lib/creative/generateCopy";
import { generatePlatformCopy } from "@/lib/content/generatePlatformCopy";
import { ALL_PLATFORMS, ContentPlatform } from "@/lib/content/platforms";
import { generateProductImage } from "@/lib/content/generateImage";
import { saveLibraryAsset, listLibraryAssets } from "@/lib/content/library";
import { listScheduledPosts } from "@/lib/content/scheduler";
import { buildContentPlan } from "@/lib/content/planner";
import { launchCampaignTree, CampaignInput, Gender } from "@/lib/creative/metaCampaign";
import { launchGoogleCampaignTree, GoogleCampaignInput } from "@/lib/creative/googleCampaign";
import { addMemoryNote } from "./memory";

/**
 * Tool schemas for the Anthropic Messages API tool-use loop. Every tool here
 * is read-only or creates something PAUSED — there is deliberately no
 * "activate" tool. Spending real money always goes through a manual button
 * in the UI after a create_* tool returns, never something the model can
 * trigger on its own mid-conversation.
 */
export const CHAT_TOOLS = [
  {
    name: "get_ads_performance",
    description: "Get live spend/conversions/ROAS etc. for the Meta or Google ad account over a recent period.",
    input_schema: {
      type: "object",
      properties: {
        platform: { type: "string", enum: ["meta", "google"] },
        days: { type: "number", description: "How many days back, e.g. 7, 30, 90" },
      },
      required: ["platform", "days"],
    },
  },
  {
    name: "get_business_performance",
    description: "Get sales/orders/member data for Juliano Pizzaria over a recent period.",
    input_schema: { type: "object", properties: { days: { type: "number" } }, required: ["days"] },
  },
  {
    name: "get_social_performance",
    description: "Get followers/engagement for one social platform over a recent period.",
    input_schema: {
      type: "object",
      properties: {
        platform: { type: "string", enum: ["facebook", "instagram", "tiktok", "youtube"] },
        days: { type: "number" },
      },
      required: ["platform", "days"],
    },
  },
  {
    name: "get_scheduled_posts",
    description: "List everything currently queued in the Scheduler across all platforms.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "get_content_plan",
    description: "Check which platforms are due or overdue for a post right now, per Adrien Brain's posting-cadence rule.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "generate_ad_copy",
    description: "Generate Meta ad copy variations (headline/primary text/description/CTA) for a product or offer.",
    input_schema: {
      type: "object",
      properties: {
        product: { type: "string" },
        offer: { type: "string" },
        tone: { type: "string" },
        details: { type: "string" },
      },
      required: ["product"],
    },
  },
  {
    name: "generate_platform_copy",
    description: "Generate tailored captions for one or more social platforms (meta, youtube, linkedin, tiktok, twitter).",
    input_schema: {
      type: "object",
      properties: {
        product: { type: "string" },
        offer: { type: "string" },
        tone: { type: "string" },
        platforms: { type: "array", items: { type: "string", enum: ALL_PLATFORMS } },
      },
      required: ["product", "platforms"],
    },
  },
  {
    name: "generate_image",
    description: "Generate a product image with AI and save it to the content library for later use in an ad or post. Returns a libraryAssetId to reference in create_meta_campaign.",
    input_schema: {
      type: "object",
      properties: { product: { type: "string" }, offer: { type: "string" }, tone: { type: "string" }, details: { type: "string" } },
      required: ["product"],
    },
  },
  {
    name: "create_meta_campaign",
    description:
      "Create a single-ad-set, single-ad Meta campaign — always created PAUSED. Nothing spends until the user clicks Activate in the UI afterwards. For a more complex multi-ad-set build, tell the user to use the Creative Factory tab instead.",
    input_schema: {
      type: "object",
      properties: {
        campaignName: { type: "string" },
        objective: { type: "string", enum: ["OUTCOME_TRAFFIC", "OUTCOME_ENGAGEMENT", "OUTCOME_AWARENESS", "OUTCOME_SALES"] },
        budgetType: { type: "string", enum: ["daily", "lifetime"] },
        budgetAmount: { type: "number", description: "Dollars" },
        linkUrl: { type: "string" },
        locationQuery: { type: "string", description: "City/suburb, e.g. 'Bondi, NSW' — leave blank to use countries" },
        radiusKm: { type: "number" },
        countries: { type: "array", items: { type: "string" }, description: "ISO country codes, fallback when no locationQuery" },
        ageMin: { type: "number" },
        ageMax: { type: "number" },
        gender: { type: "string", enum: ["all", "male", "female"] },
        interests: { type: "string", description: "Comma-separated interest names" },
        adName: { type: "string" },
        headline: { type: "string" },
        primaryText: { type: "string" },
        description: { type: "string" },
        cta: { type: "string", enum: ["Order Now", "Learn More", "Shop Now", "Get Offer", "Sign Up"] },
        libraryAssetId: { type: "string", description: "Optional — id of an image from generate_image or the content library to use as the ad's creative" },
      },
      required: ["campaignName", "objective", "budgetType", "budgetAmount", "linkUrl", "adName", "headline", "primaryText", "description", "cta"],
    },
  },
  {
    name: "create_google_search_campaign",
    description: "Create a single-ad-group Google Search campaign — always created PAUSED. Nothing spends until the user clicks Activate in the UI afterwards.",
    input_schema: {
      type: "object",
      properties: {
        campaignName: { type: "string" },
        dailyBudget: { type: "number", description: "Dollars" },
        finalUrl: { type: "string" },
        keywords: { type: "array", items: { type: "string" }, description: "Plain keyword text, broad match" },
        headlines: { type: "array", items: { type: "string" }, description: "At least 3, max 30 chars each" },
        descriptions: { type: "array", items: { type: "string" }, description: "At least 2, max 90 chars each" },
      },
      required: ["campaignName", "dailyBudget", "finalUrl", "keywords", "headlines", "descriptions"],
    },
  },
  {
    name: "remember_for_later",
    description:
      "Save a short note about something the user mentioned wanting to do in a future month (e.g. a campaign planned for August), so Adrien can bring it back up next time they sign in around that time. Only call this when a specific future plan with a rough timeframe was actually mentioned — not for every message.",
    input_schema: {
      type: "object",
      properties: {
        text: { type: "string", description: "Short summary, e.g. 'Wants to launch a back-to-school campaign in August'" },
        month: { type: "number", description: "1-12, the month this is relevant to" },
      },
      required: ["text", "month"],
    },
  },
] as const;

export async function runTool(name: string, input: Record<string, unknown>): Promise<unknown> {
  switch (name) {
    case "get_ads_performance": {
      const range = presetRange(Number(input.days) || 30);
      return getAdsSummary(input.platform as AdPlatform, range);
    }
    case "get_business_performance": {
      const range = presetRange(Number(input.days) || 30);
      return businessProvider.getSummary(range);
    }
    case "get_social_performance": {
      const range = presetRange(Number(input.days) || 30);
      return socialProvider.getSummary(input.platform as SocialPlatform, range);
    }
    case "get_scheduled_posts":
      return listScheduledPosts();
    case "get_content_plan":
      return buildContentPlan();
    case "generate_ad_copy":
      return generateAdCopy({
        product: String(input.product),
        offer: input.offer ? String(input.offer) : undefined,
        tone: input.tone ? String(input.tone) : undefined,
        details: input.details ? String(input.details) : undefined,
      });
    case "generate_platform_copy":
      return generatePlatformCopy({
        product: String(input.product),
        offer: input.offer ? String(input.offer) : undefined,
        tone: input.tone ? String(input.tone) : undefined,
        platforms: input.platforms as ContentPlatform[],
      });
    case "generate_image": {
      const base64 = await generateProductImage({
        product: String(input.product),
        offer: input.offer ? String(input.offer) : undefined,
        tone: input.tone ? String(input.tone) : undefined,
        details: input.details ? String(input.details) : undefined,
      });
      const asset = { id: crypto.randomUUID(), type: "image" as const, base64, label: String(input.product), tags: [], createdAt: new Date().toISOString(), timesUsed: 0 };
      await saveLibraryAsset(asset);
      return { libraryAssetId: asset.id, label: asset.label, note: "Saved to the content library — reference this libraryAssetId in create_meta_campaign to use it." };
    }
    case "create_meta_campaign": {
      let assets: CampaignInput["adSets"][number]["ads"][number]["assets"] = [];
      if (input.libraryAssetId) {
        const library = await listLibraryAssets();
        const found = library.find((a) => a.id === input.libraryAssetId);
        if (found?.base64) assets = [{ base64: found.base64, type: "image", format: "1:1" }];
      }
      const campaignInput: CampaignInput = {
        campaignName: String(input.campaignName),
        objective: input.objective as CampaignInput["objective"],
        budgetType: input.budgetType as CampaignInput["budgetType"],
        budgetAmount: Number(input.budgetAmount),
        campaignBudgetOptimization: true,
        linkUrl: String(input.linkUrl),
        adSets: [
          {
            name: `${input.campaignName} - Ad Set 1`,
            locationQuery: input.locationQuery ? String(input.locationQuery) : undefined,
            radiusKm: input.radiusKm ? Number(input.radiusKm) : undefined,
            countries: Array.isArray(input.countries) ? (input.countries as string[]) : [],
            ageMin: Number(input.ageMin) || 18,
            ageMax: Number(input.ageMax) || 65,
            gender: (input.gender as Gender) || "all",
            interests: input.interests ? String(input.interests) : undefined,
            placementMode: "automatic",
            ads: [
              {
                name: String(input.adName),
                headline: String(input.headline),
                primaryText: String(input.primaryText),
                description: String(input.description),
                cta: String(input.cta),
                format: "auto",
                assets,
              },
            ],
          },
        ],
      };
      return launchCampaignTree(campaignInput);
    }
    case "create_google_search_campaign": {
      const campaignInput: GoogleCampaignInput = {
        campaignName: String(input.campaignName),
        campaignType: "SEARCH",
        dailyBudget: Number(input.dailyBudget),
        finalUrl: String(input.finalUrl),
        adGroups: [
          {
            name: `${input.campaignName} - Ad Group 1`,
            keywords: (input.keywords as string[]).map((text) => ({ text, matchType: "BROAD" as const })),
            headlines: input.headlines as string[],
            descriptions: input.descriptions as string[],
          },
        ],
      };
      return launchGoogleCampaignTree(campaignInput);
    }
    case "remember_for_later":
      return addMemoryNote(String(input.text), input.month ? Number(input.month) : undefined);
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}
