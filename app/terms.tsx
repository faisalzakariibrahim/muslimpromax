import { LegalPage } from "@/features/legal/LegalPage";
import { TERMS } from "@/features/legal/content";

export default function Terms() {
  return <LegalPage title="Terms of use" sections={TERMS} />;
}
