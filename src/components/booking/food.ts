import type { StaticImageData } from "next/image";
import caramel from "./food/caramel.jpg";
import chai from "./food/chai.jpg";
import coffee from "./food/coffee.jpg";
import cola from "./food/cola.jpg";
import nachos from "./food/nachos.jpg";
import popcorn from "./food/popcorn.jpg";
import samosa from "./food/samosa.jpg";
import vada from "./food/vada.jpg";

/** Photos by menu slug. An item the kitchen adds later simply shows without one. */
export const FOOD: Record<string, StaticImageData[]> = {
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
