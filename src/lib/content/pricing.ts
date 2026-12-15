/**
 * Public pricing copy for the eight-week mentorship. Checkout charges the amounts stored in
 * payment_plans (migration 20); keep these in step when prices change.
 */
export const MENTORSHIP_PRICING = {
  regular: "$1,600",
  launch: "$800",
  promoLabel: "Launch pricing",
  plans: [
    { price: "$800", regular: "$1,600", label: "Paid in full", short: "Paid in full", note: "Best value" },
    { price: "2 × $420", regular: "2 × $840", label: "Two monthly payments", short: "Monthly", note: "$840 total" },
    { price: "8 × $110", regular: "8 × $220", label: "Eight weekly payments", short: "Weekly", note: "$880 total" },
  ],
} as const;
