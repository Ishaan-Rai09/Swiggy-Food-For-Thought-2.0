import type { Metadata } from "next";
import { Landing } from "@/components/real/landing";

export const metadata: Metadata = {
  title: "Swiggy FlexiFest — Cook what campus actually eats",
  description:
    "FlexiFest turns campus meal booking into a live number. Organisers open an event, students confirm and check in, the kitchen locks the exact count.",
};

export default function RealLanding() {
  return <Landing />;
}
