/**
 * "/practice" — simulated Swiggy, WhatsApp and Uber screens for trying BharatByte
 * safely, with the floating helper bubble and the same voice engine as "/".
 */
import type { Metadata } from "next";
import { BharatByteApp } from "@/components/BharatByteApp";

export const metadata: Metadata = {
  title: "Practice screens - BharatByte",
};

export default function PracticePage() {
  return <BharatByteApp variant="practice" />;
}
