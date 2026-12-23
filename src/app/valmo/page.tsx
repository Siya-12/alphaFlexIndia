import ValmoClient from "./ValmoClient";
import {
  NOT_ELIGIBLE_MESSAGE,
  isCurrentUserEligibleForBrand,
} from "@/lib/auth/brand-access";

export const dynamic = "force-dynamic";

export default async function ValmoPage() {
  const eligible = await isCurrentUserEligibleForBrand("VALMO");

  if (!eligible) {
    return (
      <main className="min-h-[60vh] bg-white flex items-center justify-center px-6 py-16">
        <p className="text-base font-medium text-[#0E1B4D]">
          {NOT_ELIGIBLE_MESSAGE}
        </p>
      </main>
    );
  }

  return <ValmoClient />;
}
