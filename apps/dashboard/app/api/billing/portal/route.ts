import { AppError } from "@plugreply/shared/errors";
import type { PageResponse } from "@plugreply/shared/schemas/billing";
import { backUrl, door } from "../door";

/** Dodo's page with the owner's bills and payment method. Also for somebody whose plan has ended. */
export function POST(request: Request) {
  return door(
    request,
    { buying: false },
    async ({ dodo, billing: { customerId } }): Promise<PageResponse> => {
      if (!customerId) throw new AppError("NOT_FOUND", "You don't have any bills yet.");
      return { url: await dodo.portal(customerId, backUrl()) };
    },
  );
}
