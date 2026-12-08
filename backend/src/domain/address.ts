export interface AddressParts {
  flat: string;
  building: string;
  area: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
}

/** The dairy delivers anywhere in India: any 6-digit PIN code (they never start with 0). */
export const isIndianPincode = (pincode: string) => /^[1-9]\d{5}$/.test(pincode);

/** The one line a rider reads: "Flat 102, Sea Breeze Towers, Worli Sea Face, near Atria Mall, Mumbai, Maharashtra 400018". */
export function formatAddress(p: AddressParts): string {
  return [p.flat, p.building, p.area, p.landmark && `near ${p.landmark}`, p.city, `${p.state} ${p.pincode}`]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(', ');
}
