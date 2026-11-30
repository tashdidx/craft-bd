import { MapPin } from "lucide-react";
import { DIVISION_LABELS } from "@/lib/constants";
import type { ShippingAddressSnapshot } from "@/types/domain";

interface CustomOrderDeliveryAddressProps {
  address: ShippingAddressSnapshot | null;
}

export function CustomOrderDeliveryAddress({
  address,
}: CustomOrderDeliveryAddressProps) {
  return (
    <section className="rounded-3xl border border-border bg-card p-6">
      <h2 className="flex items-center gap-2 text-xl leading-tight">
        <MapPin aria-hidden="true" className="size-4 text-primary" strokeWidth={1.7} />
        Delivery address
      </h2>
      {address ? (
        <address className="mt-3 text-sm not-italic leading-6 text-muted-foreground">
          <span className="block font-medium text-foreground">
            {address.recipient_name}
          </span>
          <span className="block">{address.phone}</span>
          <span className="block">{address.address_line1}</span>
          {address.address_line2 ? (
            <span className="block">{address.address_line2}</span>
          ) : null}
          <span className="block">
            {address.city}, {address.district}
          </span>
          <span className="block">
            {DIVISION_LABELS[address.division] ?? address.division}
            {address.postal_code ? ` ${address.postal_code}` : ""}
          </span>
        </address>
      ) : (
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          No delivery address was recorded for this request.
        </p>
      )}
    </section>
  );
}
