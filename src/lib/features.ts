import switches from "./features.json";

/**
 * What this release shows. Turn one to true in features.json to bring it back:
 *  - appLocking: Salah Focus. Needs the native ScreenTime module (still to be
 *    written) and Apple's Family Controls approval. app.config.ts reads it too.
 *  - plus: badges, plan comparison and paywall. Needs a purchase provider.
 *  - unfinishedTools: the "Soon" icons in Tools, and the Hadith page.
 */
export const FEATURES: { appLocking: boolean; plus: boolean; unfinishedTools: boolean } = switches;
