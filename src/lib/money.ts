export const CURRENCY = "₹";
export const fmtMoney = (n: number) =>
  `${n < 0 ? "-" : ""}${CURRENCY}${new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(n))}`;
