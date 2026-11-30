import {Navigate, useParams, useSearchParams} from 'react-router-dom';

/** Preserve saved management links while keeping one canonical screen per workspace. */
export default function LegacyManagementRoute() {
  const {section} = useParams();
  const [params] = useSearchParams();
  if (section === 'reviews') return <Navigate to="/profesor?section=applications" replace/>;
  if (section === 'inclusion') return <Navigate to="/profesor?section=inclusion" replace/>;
  if (section === 'subjects' || section === 'topics') return <Navigate to={'/profesor?section=subjects&kind='+section} replace/>;
  const next = new URLSearchParams(params);
  if (section && section !== 'overview') next.set('section', section);
  return <Navigate to={'/admin' + (next.size ? '?' + next.toString() : '')} replace/>;
}
