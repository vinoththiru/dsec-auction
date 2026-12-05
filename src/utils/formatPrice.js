export function toCrores(lakhs) {
  return (Number(lakhs || 0) / 100).toFixed(2);
}

export function formatCr(lakhs) {
  return `₹ ${toCrores(lakhs)} Cr`;
}
