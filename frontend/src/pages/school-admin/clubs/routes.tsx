import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import {
  ClubsManagementView,
  type WorkspaceTab,
} from '../../../school-admin/modules/ClubsManagementView';
import { NotFoundPage } from '../_shared/NotFoundPage';

const WORKSPACE_TAB_SEGMENT: Record<WorkspaceTab, string> = {
  OVERVIEW: 'overview',
  MEMBERS: 'members',
  REQUESTS: 'requests',
  SESSIONS: 'activities',
  ACTIVITIES: 'activities',
  ANNOUNCEMENTS: 'announcements',
  ATTENDANCE: 'activities',
  STATUS: 'status',
  ACHIEVEMENTS: 'achievements',
  CERTIFICATES: 'certificates',
  REPORTS: 'achievements',
  SETTINGS: 'edit',
};

function ClubsListRoute({ openCreate = false }: { openCreate?: boolean }) {
  const { accessToken, notify } = useSchoolAdminContext();
  const navigate = useNavigate();
  return (
    <ClubsManagementView
      accessToken={accessToken}
      onNotify={notify}
      activeClubId={null}
      onSelectClub={(clubId) =>
        navigate(clubId ? `/school-admin/clubs/${clubId}/overview` : '/school-admin/clubs')
      }
      openCreate={openCreate}
      onCloseCreate={() => navigate('/school-admin/clubs')}
    />
  );
}

function ClubWorkspaceRoute({ workspaceTab }: { workspaceTab: WorkspaceTab }) {
  const { clubId } = useParams();
  const { accessToken, notify } = useSchoolAdminContext();
  const navigate = useNavigate();
  if (!clubId) {
    return (
      <NotFoundPage
        title="Club Not Found"
        message="Missing club identifier in URL."
        backTo="/school-admin/clubs"
        backLabel="Back to Clubs"
      />
    );
  }
  return (
    <ClubsManagementView
      accessToken={accessToken}
      onNotify={notify}
      activeClubId={clubId}
      onSelectClub={(nextId) =>
        navigate(nextId ? `/school-admin/clubs/${nextId}/overview` : '/school-admin/clubs')
      }
      activeWorkspaceTab={workspaceTab}
      onWorkspaceTabChange={(nextTab) =>
        navigate(`/school-admin/clubs/${clubId}/${WORKSPACE_TAB_SEGMENT[nextTab]}`)
      }
    />
  );
}

export function ClubsRoutes() {
  return (
    <Routes>
      <Route index element={<ClubsListRoute />} />
      {/* Static route declared before :clubId */}
      <Route path="create" element={<ClubsListRoute openCreate />} />
      {/* Dynamic club workspace routes */}
      <Route path=":clubId" element={<Navigate to="overview" replace />} />
      <Route path=":clubId/overview" element={<ClubWorkspaceRoute workspaceTab="OVERVIEW" />} />
      <Route path=":clubId/members" element={<ClubWorkspaceRoute workspaceTab="MEMBERS" />} />
      <Route path=":clubId/requests" element={<ClubWorkspaceRoute workspaceTab="REQUESTS" />} />
      <Route path=":clubId/activities" element={<ClubWorkspaceRoute workspaceTab="ACTIVITIES" />} />
      <Route
        path=":clubId/announcements"
        element={<ClubWorkspaceRoute workspaceTab="ANNOUNCEMENTS" />}
      />
      <Route
        path=":clubId/discussions"
        element={<ClubWorkspaceRoute workspaceTab="ANNOUNCEMENTS" />}
      />
      <Route path=":clubId/achievements" element={<ClubWorkspaceRoute workspaceTab="REPORTS" />} />
      <Route path=":clubId/edit" element={<ClubWorkspaceRoute workspaceTab="SETTINGS" />} />
      <Route
        path="*"
        element={
          <NotFoundPage
            title="Club Page Not Found"
            backTo="/school-admin/clubs"
            backLabel="Back to Clubs"
          />
        }
      />
    </Routes>
  );
}

export default ClubsRoutes;
