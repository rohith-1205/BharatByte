/**
 * 404 page: a calm "We couldn't find that page. Let's go back." message
 * with a big "Back to home" button, in the elder's saved language.
 */
import { FriendlyErrorScreen } from "@/components/FriendlyErrorScreen";

export default function NotFound() {
  return <FriendlyErrorScreen kind="not_found" />;
}
