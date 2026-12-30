// The cookie policy: the shared legal document layout, the cookies page's
// own approved copy (it carries the site's one data table).

import LegalDoc from "./LegalDoc";
import type { NativeRouteProps } from "./registry";

export default function CookiesPage(props: NativeRouteProps) {
  return <LegalDoc {...props} />;
}
