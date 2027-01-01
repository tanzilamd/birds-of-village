/** Shared by the checkout page (to show the fee at once) and the server (which decides the real fee). */
export interface DeliveryZone {
  id: number;
  nameBn: string;
  nameEn: string;
  /** null means the owner has not set a charge yet, so the zone cannot take orders. */
  fee: number | null;
  /** Orders of this amount or more ship free. null turns the rule off. */
  freeOver: number | null;
  noteBn: string;
  noteEn: string;
  isDefault: boolean;
  districts: string[];
}

/** A district uses the zone that lists it, otherwise the default zone. */
export function findZone(zones: DeliveryZone[], district: string): DeliveryZone | null {
  if (!district) return null;
  return zones.find((zone) => zone.districts.includes(district)) ?? zones.find((zone) => zone.isDefault) ?? null;
}

export function zoneFee(zone: DeliveryZone | null, subtotal: number): number | null {
  if (!zone || zone.fee === null) return null;
  return zone.freeOver !== null && subtotal >= zone.freeOver ? 0 : zone.fee;
}
