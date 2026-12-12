import type {ReactNode} from 'react';
import {useWorkspaceAccess} from '../../context/WorkspaceAccessContext';
import WorkspaceRoute from './WorkspaceRoute';

/** Faculty are admitted to workshop rooms by the classroom's server-checked loader. */
export default function ClassroomRoute({children}:{children:ReactNode}){
 const {workspace}=useWorkspaceAccess();
 return <WorkspaceRoute workspace={workspace==='professor'?'professor':'student'}>{children}</WorkspaceRoute>;
}
