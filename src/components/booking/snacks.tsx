"use client";
import Image, { type StaticImageData } from "next/image";
import { cn } from "@/components/ui";
import { inr } from "./format";
import caramel from "./food/caramel.jpg";
import chai from "./food/chai.jpg";
import coffee from "./food/coffee.jpg";
import cola from "./food/cola.jpg";
import nachos from "./food/nachos.jpg";
import popcorn from "./food/popcorn.jpg";
import samosa from "./food/samosa.jpg";
import vada from "./food/vada.jpg";
import "./checkout.css";

export interface FnbItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  pricePaise: number;
  isCombo: boolean;
  veg: boolean;
}

/** Photos by menu slug. An item the kitchen adds later simply shows without one. */
const FOOD: Record<string, StaticImageData[]> = {
  "salted-popcorn": [popcorn],
  "caramel-popcorn": [caramel],
  "vada-pav": [vada],
  samosa: [samosa],
  nachos: [nachos],
  "masala-chai": [chai],
  "cold-coffee": [coffee],
  "soft-drink": [cola],
  "interval-combo": [popcorn, cola],
  "chai-samosa-combo": [samosa, chai],
  "family-combo": [popcorn, nachos, cola],
};

export const Photos = ({ item, sizes }: { item: FnbItem; sizes: string }) => (
  <div className="bk-food" aria-hidden>
    {FOOD[item.slug]?.map((src) => (
      <span key={src.src}>
        <Image src={src} alt="" fill sizes={sizes} placeholder="blur" />
      </span>
    ))}
  </div>
);

export const VegMark = ({ veg, t }: { veg: boolean; t: { veg: string; nonVeg: string } }) => (
  <span
    role="img"
    aria-label={veg ? t.veg : t.nonVeg}
    className="bk-veg"
    data-veg={veg || undefined}
  >
    <i />
  </span>
);

export function SnackList({
  items,
  qty,
  t,
  counter,
  className,
}: {
  items: FnbItem[];
  qty: Record<string, number>;
  t: { veg: string; nonVeg: string };
  counter: (item: FnbItem) => React.ReactNode;
  className?: string;
}) {
  return (
    <ul className={cn("bk-snacks", className)}>
      {items.map((item) => (
        <li key={item.id} data-on={(qty[item.id] ?? 0) > 0 || undefined}>
          <Photos item={item} sizes="124px" />
          <div>
            <h3>
              <VegMark veg={item.veg} t={t} /> {item.name}
            </h3>
            <p>{item.description}</p>
          </div>
          <b className="bk-num">{inr(item.pricePaise)}</b>
          {counter(item)}
        </li>
      ))}
    </ul>
  );
}
