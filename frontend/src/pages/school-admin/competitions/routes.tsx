import { useState } from 'react';
import { Navigate, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../../../school-admin/api';
import { CompetitionDetailsModal } from '../../../school-admin/modules/CompetitionDetailsModal';
import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import {
  CompetitionManagementView,
  type CompetitionTab,
} from '../../../school-admin/modules/CompetitionManagementView';
import { NotFoundPage } from '../_shared/NotFoundPage';

const TAB_TO_SEGMENT: Record<CompetitionTab, string> = {
  DISCOVER: 'discover',
  PARTICIPATIONS: 'participation',
  RESULTS: 'results',
};

function CompetitionsTabRoute({ tab }: { tab: CompetitionTab }) {
  const { accessToken, notify } = useSchoolAdminContext();
  const navigate = useNavigate();
  return (
    <CompetitionManagementView
      accessToken={accessToken}
      onNotify={notify}
      activeTab={tab}
      onTabChange={(next) => navigate(`/school-admin/competitions/${TAB_TO_SEGMENT[next]}`)}
    />
  );
}

function CompetitionDetailRoute({ tab }: { tab: CompetitionTab }) {
  const { competitionId } = useParams();
  const { accessToken, notify } = useSchoolAdminContext();
  const navigate = useNavigate();
  if (!competitionId) {
    return (
      <NotFoundPage
        title="Competition Not Found"
        message="Missing competition identifier in URL."
        backTo="/school-admin/competitions/discover"
        backLabel="Back to Competitions"
      />
    );
  }
  return (
    <CompetitionManagementView
      accessToken={accessToken}
      onNotify={notify}
      activeTab={tab}
      onTabChange={(next) => navigate(`/school-admin/competitions/${TAB_TO_SEGMENT[next]}`)}
    />
  );
}

function CompetitionDiscoverDetailsPage() {
  const [searchParams] = useSearchParams();
  const id = searchParams.get('id');
  const { accessToken, notify } = useSchoolAdminContext();
  const navigate = useNavigate();
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  if (!id) {
    return (
      <NotFoundPage
        title="Competition Not Found"
        message="Missing competition identifier in URL."
        backTo="/school-admin/competitions/discover"
        backLabel="Back to Discover"
      />
    );
  }

  return (
    <CompetitionDetailsModal
      competitionId={id}
      accessToken={accessToken}
      confirmingId={confirmingId}
      asPage
      onNotify={notify}
      onConfirm={async (competitionId) => {
        setConfirmingId(competitionId);
        try {
          await apiRequest(`/school-admin/competitions/${competitionId}/participate`, accessToken, {
            method: 'POST',
            body: JSON.stringify({ status: 'CONFIRMED' }),
          });
          notify('School participation confirmed', 'success');
        } finally {
          setConfirmingId(null);
        }
      }}
      onDecline={async (competitionId) => {
        setConfirmingId(competitionId);
        try {
          await apiRequest(`/school-admin/competitions/${competitionId}/participate`, accessToken, {
            method: 'POST',
            body: JSON.stringify({ status: 'WITHDRAWN' }),
          });
          notify('Competition declined', 'success');
        } finally {
          setConfirmingId(null);
        }
      }}
      onClose={() => navigate('/school-admin/competitions/discover')}
    />
  );
}

export function CompetitionRoutes() {
  return (
    <Routes>
      <Route index element={<Navigate to="/school-admin/competitions/discover" replace />} />
      {/* Static routes declared before :competitionId */}
      <Route path="discover/view-details" element={<CompetitionDiscoverDetailsPage />} />
      <Route path="discover" element={<CompetitionsTabRoute tab="DISCOVER" />} />
      <Route path="participation" element={<CompetitionsTabRoute tab="PARTICIPATIONS" />} />
      <Route path="results" element={<CompetitionsTabRoute tab="RESULTS" />} />
      {/* Dynamic competition detail routes */}
      <Route path=":competitionId" element={<CompetitionDetailRoute tab="DISCOVER" />} />
      <Route
        path=":competitionId/teams"
        element={<CompetitionDetailRoute tab="PARTICIPATIONS" />}
      />
      <Route
        path=":competitionId/participants"
        element={<CompetitionDetailRoute tab="PARTICIPATIONS" />}
      />
      <Route path=":competitionId/results" element={<CompetitionDetailRoute tab="RESULTS" />} />
      <Route
        path="*"
        element={
          <NotFoundPage
            title="Competition Page Not Found"
            backTo="/school-admin/competitions/discover"
            backLabel="Back to Competitions"
          />
        }
      />
    </Routes>
  );
}

export default CompetitionRoutes;
