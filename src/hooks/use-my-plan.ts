import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMyPlan } from "@/lib/plan-allowances.functions";

export const MY_PLAN_KEY = ["talent", "my-plan"];
/** The signed-in talent's plan, cycle and allowance use. */
export function useMyPlan() {
  const load = useServerFn(getMyPlan);
  return useQuery({ queryKey: MY_PLAN_KEY, queryFn: () => load(), staleTime: 30_000 });
}
