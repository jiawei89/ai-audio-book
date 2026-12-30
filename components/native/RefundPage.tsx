// The refund policy: the shared legal document layout, the refund page's
// own approved copy (its "how to ask" section runs as numbered steps).

import LegalDoc from "./LegalDoc";
import type { NativeRouteProps } from "./registry";

export default function RefundPage(props: NativeRouteProps) {
  return <LegalDoc {...props} />;
}
