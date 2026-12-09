/** Presentation only: deterministic markup keeps the first render identical in SSR. */
export function OpticalAtmosphere() {
  return (
    <div className="optical-atmosphere" aria-hidden="true">
      <div className="optical-particles">
        {Array.from({ length: 36 }, (_, i) => <i key={i} />)}
      </div>
      <div className="optical-horizon" />
    </div>
  );
}