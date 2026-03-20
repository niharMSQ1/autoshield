/**
 * @param {{ title: string, lead?: string }} props
 */
export function PageHeader({ title, lead }) {
  return (
    <header className="page-route-header">
      <h1 className="page-route-header__title">{title}</h1>
      {lead ? <p className="page-route-header__lead">{lead}</p> : null}
    </header>
  );
}
