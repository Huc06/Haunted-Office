import CityView from "@/components/CityView";
import { discoverCity } from "@/lib/city-reader";
import { loadCityGhosts } from "@/lib/city-ghosts";
import { configuredPublicDocsUrl } from "@/lib/connect-data";

export const dynamic = "force-dynamic";

export default async function Page() {
  const ghostData = await loadCityGhosts();
  const city = await discoverCity({ ghosts: ghostData.ghosts });
  return <CityView city={city} ghostData={ghostData} documentationUrl={configuredPublicDocsUrl()} />;
}
