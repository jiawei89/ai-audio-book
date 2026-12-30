// The privacy policy: the shared legal document layout, the privacy page's
// own approved copy.

import LegalDoc from "./LegalDoc";
import type { NativeRouteProps } from "./registry";

export default function PrivacyPage(props: NativeRouteProps) {
  return <LegalDoc {...props} />;
}
