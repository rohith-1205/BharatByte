/**
 * Layout for /family: only sets the page title ("BharatByte Family"), because
 * the family page itself is a client component and cannot export metadata.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "BharatByte Family",
};

export default function FamilyLayout({ children }: { children: ReactNode }) {
  return children;
}
