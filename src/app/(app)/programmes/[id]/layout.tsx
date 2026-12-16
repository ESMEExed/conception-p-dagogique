import { OngletsFormation } from "@/components/formation/onglets";

/** Toutes les pages d'une formation partagent ses rubriques. */
export default async function LayoutFormation({ children, params }: LayoutProps<"/programmes/[id]">) {
  const { id } = await params;
  return (
    <>
      <OngletsFormation id={id} />
      {children}
    </>
  );
}
