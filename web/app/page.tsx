import type { Metadata } from "next";
import ProductApp from "./components/product/ProductApp";

export const metadata: Metadata = {
  title: "Trading review",
  description: "Understand what is helping or hurting your trading after fees and funding.",
};

export default function Home() {
  return <ProductApp />;
}
