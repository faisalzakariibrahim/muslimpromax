import type { Metadata } from "next";
import { AdminApp } from "./AdminApp";
import "./admin.css";

export const metadata: Metadata = { title: "Admin · MuslimProMax", robots: { index: false, follow: false } };

export default function Page() {
  return <AdminApp />;
}
