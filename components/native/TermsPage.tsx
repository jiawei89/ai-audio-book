// The terms of service: the shared legal document layout, the terms page's
// own approved copy.

import LegalDoc from "./LegalDoc";
import type { NativeRouteProps } from "./registry";

export default function TermsPage(props: NativeRouteProps) {
  return <LegalDoc {...props} />;
}
