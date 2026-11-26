import CityView from "@/components/CityView";
import { discoverCity } from "@/lib/city-reader";

export const dynamic = "force-dynamic";

export default async function Page() {
  const city = await discoverCity();
  return <CityView city={city} />;
}
