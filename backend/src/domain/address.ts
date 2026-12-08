export interface AddressParts {
  flat: string;
  building: string;
  area: string;
  landmark: string;
  pincode: string;
}

/** The dairy delivers in Mumbai: pincodes 400001 to 400104. */
export const isServedPincode = (pincode: string) => /^400\d{3}$/.test(pincode) && Number(pincode) >= 400001 && Number(pincode) <= 400104;

/** The one line a rider reads: "Flat 102, Sea Breeze Towers, Worli Sea Face, near Atria Mall, Mumbai 400018". */
export function formatAddress(p: AddressParts): string {
  return [p.flat, p.building, p.area, p.landmark && `near ${p.landmark}`, `Mumbai ${p.pincode}`]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(', ');
}
