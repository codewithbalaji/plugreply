import { byInvitation } from "./ByInvitation";
import { Question } from "./Question";

/** Asked on the front page and with the prices, so that nobody finds out only after signing up. */
export const WhoCanJoin = () => (
  <Question under="h2" title="Can every business join now?">
    <p>
      Not yet. Clinics, schools, coaching centres and websites made with Shopify have to wait. Every
      other business with a website can {byInvitation ? "ask for an invitation" : "make an account"}{" "}
      now.
    </p>
  </Question>
);
