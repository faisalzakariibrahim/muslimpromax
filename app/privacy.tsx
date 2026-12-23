import { LegalPage } from "@/features/legal/LegalPage";
import { PRIVACY } from "@/features/legal/content";

/** Public: both app stores link to this page. */
export default function Privacy() {
  return <LegalPage title="Privacy policy" sections={PRIVACY} />;
}
