import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiDownload, apiRequest } from '../../school-admin/api';
import {
  EmptyPanel,
  ErrorPanel,
  LoadingPanel,
  Pill,
  SaModal,
  fmtDate,
} from '../components/SuperAdminUi';
import type { NotifyFn } from '../types';
import { LearningHubOverviewView } from './EcosystemViews';
import {
  LearningHubResourceEditor,
  type EditableResource,
} from './LearningHubResourceEditor';

type Tab =
  | 'RESOURCES'
  | 'COURSES'
  | 'PRACTICE_QUIZZES'
  | 'PATHWAYS'
  | 'CAREERS'
  | 'REVIEW_QUEUE'
  | 'TAXONOMY'
  | 'SCHOOL_MONITOR';

interface ResourceItem {
  id: string;
  title: string;
  description: string;
  resourceType: string;
  subjectName: string;
  topic: string | null;
  targetClasses: string[];
  difficulty: string;
  durationMinutes: number | null;
  videoUrl: string | null;
  externalUrl: string | null;
  attachmentFileId: string | null;
  isFeatured: boolean;
  status: string;
  authorName: string | null;
  authorRole: string;
  reviewNote: string | null;
  createdAt: string;
  _count?: { bookmarks: number; progress: number };
}

interface CourseItem {
  id: string;
  title: string;
  subjectName: string;
  difficulty: string;
  status: string;
  isFeatured: boolean;
  modules: { id: string; title: string; lessons: { id: string; title: string }[] }[];
}

interface PracticeQuizItem {
  id: string;
  title: string;
  subjectName: string;
  topic: string | null;
  difficulty: string;
  durationMinutes: number | null;
  maxAttempts: number;
  passPercent: number;
  status: string;
  _count: { questions: number; attempts: number };
}

interface PathwayItem {
  id: string;
  title: string;
  categoryName: string;
  difficulty: string;
  status: string;
  steps: { id: string; title: string; stepType: string; isRequired: boolean }[];
  _count: { progress: number };
}

interface CareerItem {
  id: string;
  title: string;
  categoryName: string;
  summary: string;
  requiredSkills: string[];
  relatedSubjects: string[];
  status: string;
}

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
}

interface SubjectItem {
  id: string;
  name: string;
  code: string | null;
  category?: { name: string } | null;
  isActive: boolean;
}

export function LearningHubMgmtView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: NotifyFn;
}) {
  const [tab, setTab] = useState<Tab>('RESOURCES');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [reviewQueue, setReviewQueue] = useState<ResourceItem[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [quizzes, setQuizzes] = useState<PracticeQuizItem[]>([]);
  const [pathways, setPathways] = useState<PathwayItem[]>([]);
  const [careers, setCareers] = useState<CareerItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);

  const [resFilterType, setResFilterType] = useState('');
  const [resFilterStatus, setResFilterStatus] = useState('');
  const [resSearch, setResSearch] = useState('');

  // Modals
  const [resModal, setResModal] = useState(false);
  const [editingResource, setEditingResource] = useState<EditableResource | null>(null);

  const [reviewTarget, setReviewTarget] = useState<ResourceItem | null>(null);
  const [reviewAction, setReviewAction] = useState<'APPROVED' | 'REJECTED' | 'INFO_REQUESTED'>('APPROVED');
  const [reviewRemarks, setReviewRemarks] = useState('');

  const [courseModal, setCourseModal] = useState(false);
  const [coursePreview, setCoursePreview] = useState(false);
  const [courseForm, setCourseForm] = useState({
    title: '',
    shortDescription: '',
    description: '',
    categoryId: '',
    subjectName: '',
    difficulty: 'BEGINNER',
    targetClasses: '',
    targetAudience: '',
    prerequisites: '',
    learningObjectives: '',
    skillsGained: '',
    estimatedMinutes: '',
    instructorName: '',
    language: 'English',
    thumbnailUrl: '',
    isFeatured: false,
    status: 'PUBLISHED',
  });
  const [moduleTarget, setModuleTarget] = useState<CourseItem | null>(null);
  const [moduleTitle, setModuleTitle] = useState('');
  const [lessonTarget, setLessonTarget] = useState<{ moduleId: string; title: string } | null>(null);
  const [lessonForm, setLessonForm] = useState({
    title: '',
    description: '',
    contentType: 'NOTES',
    videoUrl: '',
    externalUrl: '',
    durationMinutes: '',
    contentBody: '',
  });

  const [quizModal, setQuizModal] = useState(false);
  const [quizPreview, setQuizPreview] = useState(false);
  const [quizForm, setQuizForm] = useState({
    title: '',
    description: '',
    instructions: '',
    subjectName: '',
    topic: '',
    targetClasses: '',
    difficulty: 'BEGINNER',
    durationMinutes: '15',
    maxAttempts: '5',
    passPercent: '60',
    totalMarks: '',
    randomizeQuestions: false,
    showExplanations: true,
    status: 'PUBLISHED',
  });
  const [activeQuizId, setActiveQuizId] = useState<string | null>(null);
  const [qForm, setQForm] = useState({
    questionText: '',
    questionType: 'MULTIPLE_CHOICE',
    options: 'Option A, Option B, Option C, Option D',
    correctAnswer: 'Option A',
    explanation: '',
    marks: '1',
  });

  const [pathwayModal, setPathwayModal] = useState(false);
  const [pathwayPreview, setPathwayPreview] = useState(false);
  const [pathwayForm, setPathwayForm] = useState({
    title: '',
    description: '',
    detailedOverview: '',
    categoryName: 'Technology',
    thumbnailUrl: '',
    difficulty: 'BEGINNER',
    targetClasses: '',
    estimatedMinutes: '120',
    prerequisites: '',
    skillsGained: '',
    isFeatured: false,
    status: 'PUBLISHED',
  });
  const [stepTarget, setStepTarget] = useState<PathwayItem | null>(null);
  const [stepForm, setStepForm] = useState({
    title: '',
    description: '',
    learningObjective: '',
    stepType: 'RESOURCE',
    resourceId: '',
    courseId: '',
    practiceQuizId: '',
    externalUrl: '',
    requiresQuizPass: false,
  });

  const [careerModal, setCareerModal] = useState(false);
  const [careerPreview, setCareerPreview] = useState(false);
  const [careerForm, setCareerForm] = useState({
    title: '',
    categoryName: 'Technology',
    summary: '',
    description: '',
    imageUrl: '',
    responsibilities: '',
    requiredSkills: '',
    relatedSubjects: '',
    educationPathways: '',
    suggestedProjects: '',
    certifications: '',
    careerOpportunities: '',
    isFeatured: false,
    status: 'PUBLISHED',
  });

  const [catName, setCatName] = useState('');
  const [subName, setSubName] = useState('');
  const [subCode, setSubCode] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rq = new URLSearchParams();
      if (resFilterType) rq.set('resourceType', resFilterType);
      if (resFilterStatus) rq.set('status', resFilterStatus);
      if (resSearch.trim()) rq.set('search', resSearch.trim());

      const [rRes, revRes, cRes, qRes, pRes, carRes, catRes, subRes] = await Promise.all([
        apiRequest<{ items: ResourceItem[] }>(`/learning-hub/admin/resources?${rq}`, accessToken),
        apiRequest<{ items: ResourceItem[] }>(
          '/learning-hub/admin/resources?status=PENDING_REVIEW',
          accessToken,
        ),
        apiRequest<{ courses: CourseItem[] }>('/learning-hub/admin/courses', accessToken),
        apiRequest<{ quizzes: PracticeQuizItem[] }>('/learning-hub/admin/practice-quizzes', accessToken),
        apiRequest<{ pathways: PathwayItem[] }>('/learning-hub/admin/pathways', accessToken),
        apiRequest<{ careers: CareerItem[] }>('/learning-hub/admin/careers', accessToken),
        apiRequest<{ categories: CategoryItem[] }>('/learning-hub/admin/categories', accessToken),
        apiRequest<{ subjects: SubjectItem[] }>('/learning-hub/admin/subjects', accessToken),
      ]);
      setResources(rRes.items);
      setReviewQueue(revRes.items);
      setCourses(cRes.courses);
      setQuizzes(qRes.quizzes);
      setPathways(pRes.pathways);
      setCareers(carRes.careers);
      setCategories(catRes.categories);
      setSubjects(subRes.subjects);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Learning Hub management data');
    } finally {
      setLoading(false);
    }
  }, [accessToken, resFilterStatus, resFilterType, resSearch]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function patchResource(id: string, patch: Record<string, unknown>, msg: string) {
    try {
      await apiRequest(`/learning-hub/admin/resources/${id}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      onNotify(msg, 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  }

  async function submitReview(e: FormEvent) {
    e.preventDefault();
    if (!reviewTarget) return;
    try {
      await apiRequest(`/learning-hub/admin/resources/${reviewTarget.id}/review`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ action: reviewAction, remarks: reviewRemarks }),
      });
      setReviewTarget(null);
      setReviewRemarks('');
      onNotify(`Review recorded: ${reviewAction}`, 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Review failed', 'error');
    }
  }

  async function submitCourse(e: FormEvent) {
    e.preventDefault();
    try {
      const splitList = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
      await apiRequest('/learning-hub/admin/courses', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          title: courseForm.title,
          shortDescription: courseForm.shortDescription || undefined,
          description: courseForm.description,
          categoryId: courseForm.categoryId || undefined,
          subjectName: courseForm.subjectName,
          difficulty: courseForm.difficulty,
          targetClasses: splitList(courseForm.targetClasses),
          targetAudience: courseForm.targetAudience || undefined,
          prerequisites: splitList(courseForm.prerequisites),
          learningObjectives: splitList(courseForm.learningObjectives),
          skillsGained: splitList(courseForm.skillsGained),
          estimatedMinutes: courseForm.estimatedMinutes ? Number(courseForm.estimatedMinutes) : undefined,
          instructorName: courseForm.instructorName || undefined,
          language: courseForm.language || undefined,
          thumbnailUrl: courseForm.thumbnailUrl || undefined,
          isFeatured: courseForm.isFeatured,
          status: courseForm.status,
        }),
      });
      setCourseModal(false);
      setCoursePreview(false);
      onNotify('Course created', 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create course', 'error');
    }
  }

  async function submitModule(e: FormEvent) {
    e.preventDefault();
    if (!moduleTarget) return;
    try {
      await apiRequest(`/learning-hub/admin/courses/${moduleTarget.id}/modules`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ title: moduleTitle }),
      });
      setModuleTarget(null);
      setModuleTitle('');
      onNotify('Module added to course', 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add module', 'error');
    }
  }

  async function submitLesson(e: FormEvent) {
    e.preventDefault();
    if (!lessonTarget) return;
    try {
      await apiRequest(`/learning-hub/admin/modules/${lessonTarget.moduleId}/lessons`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          title: lessonForm.title,
          description: lessonForm.description || undefined,
          contentType: lessonForm.contentType,
          videoUrl: lessonForm.videoUrl || undefined,
          externalUrl: lessonForm.externalUrl || undefined,
          durationMinutes: lessonForm.durationMinutes ? Number(lessonForm.durationMinutes) : undefined,
          contentBody: lessonForm.contentBody || undefined,
        }),
      });
      setLessonTarget(null);
      setLessonForm({ title: '', description: '', contentType: 'NOTES', videoUrl: '', externalUrl: '', durationMinutes: '', contentBody: '' });
      onNotify('Lesson added to module', 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add lesson', 'error');
    }
  }

  async function submitQuiz(e: FormEvent) {
    e.preventDefault();
    try {
      const created = await apiRequest<{ id: string }>('/learning-hub/admin/practice-quizzes', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          title: quizForm.title,
          description: quizForm.description || undefined,
          instructions: quizForm.instructions || undefined,
          subjectName: quizForm.subjectName,
          topic: quizForm.topic || undefined,
          targetClasses: quizForm.targetClasses.split(',').map((s) => s.trim()).filter(Boolean),
          difficulty: quizForm.difficulty,
          durationMinutes: Number(quizForm.durationMinutes) || undefined,
          maxAttempts: Number(quizForm.maxAttempts) || 5,
          passPercent: Number(quizForm.passPercent) || 60,
          totalMarks: quizForm.totalMarks ? Number(quizForm.totalMarks) : undefined,
          randomizeQuestions: quizForm.randomizeQuestions,
          showExplanations: quizForm.showExplanations,
          status: quizForm.status,
        }),
      });
      setQuizModal(false);
      setQuizPreview(false);
      setActiveQuizId(created.id);
      onNotify('Practice quiz created — add questions below', 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create practice quiz', 'error');
    }
  }

  async function submitPracticeQuestion(e: FormEvent) {
    e.preventDefault();
    if (!activeQuizId) return;
    try {
      const options =
        qForm.questionType === 'TRUE_FALSE'
          ? ['True', 'False']
          : qForm.options.split(',').map((s) => s.trim()).filter(Boolean);
      const correctAnswer =
        qForm.questionType === 'MULTIPLE_SELECT'
          ? qForm.correctAnswer.split(',').map((s) => s.trim()).filter(Boolean)
          : qForm.correctAnswer.trim();
      await apiRequest(`/learning-hub/admin/practice-quizzes/${activeQuizId}/questions`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          questionText: qForm.questionText,
          questionType: qForm.questionType,
          options,
          correctAnswer,
          explanation: qForm.explanation || undefined,
          marks: Number(qForm.marks) || 1,
        }),
      });
      setQForm((p) => ({ ...p, questionText: '', explanation: '' }));
      onNotify('Practice question added', 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add question', 'error');
    }
  }

  async function submitPathway(e: FormEvent) {
    e.preventDefault();
    try {
      const splitList = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
      await apiRequest('/learning-hub/admin/pathways', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          title: pathwayForm.title,
          description: pathwayForm.description,
          detailedOverview: pathwayForm.detailedOverview || undefined,
          categoryName: pathwayForm.categoryName,
          thumbnailUrl: pathwayForm.thumbnailUrl || undefined,
          difficulty: pathwayForm.difficulty,
          targetClasses: splitList(pathwayForm.targetClasses),
          estimatedMinutes: Number(pathwayForm.estimatedMinutes) || undefined,
          prerequisites: splitList(pathwayForm.prerequisites),
          skillsGained: splitList(pathwayForm.skillsGained),
          isFeatured: pathwayForm.isFeatured,
          status: pathwayForm.status,
        }),
      });
      setPathwayModal(false);
      setPathwayPreview(false);
      onNotify('Skill pathway created', 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create pathway', 'error');
    }
  }

  async function submitStep(e: FormEvent) {
    e.preventDefault();
    if (!stepTarget) return;
    try {
      await apiRequest(`/learning-hub/admin/pathways/${stepTarget.id}/steps`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          title: stepForm.title,
          description: stepForm.description || undefined,
          learningObjective: stepForm.learningObjective || undefined,
          stepType: stepForm.stepType,
          resourceId: stepForm.resourceId || undefined,
          courseId: stepForm.courseId || undefined,
          practiceQuizId: stepForm.practiceQuizId || undefined,
          externalUrl: stepForm.externalUrl || undefined,
          requiresQuizPass: stepForm.requiresQuizPass,
        }),
      });
      setStepTarget(null);
      setStepForm({
        title: '', description: '', learningObjective: '', stepType: 'RESOURCE',
        resourceId: '', courseId: '', practiceQuizId: '', externalUrl: '', requiresQuizPass: false,
      });
      onNotify('Step added to pathway', 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add step', 'error');
    }
  }

  async function submitCareer(e: FormEvent) {
    e.preventDefault();
    try {
      const splitList = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
      await apiRequest('/learning-hub/admin/careers', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          title: careerForm.title,
          categoryName: careerForm.categoryName,
          summary: careerForm.summary,
          description: careerForm.description,
          imageUrl: careerForm.imageUrl || undefined,
          responsibilities: splitList(careerForm.responsibilities),
          requiredSkills: splitList(careerForm.requiredSkills),
          relatedSubjects: splitList(careerForm.relatedSubjects),
          educationPathways: splitList(careerForm.educationPathways),
          suggestedProjects: splitList(careerForm.suggestedProjects),
          certifications: splitList(careerForm.certifications),
          careerOpportunities: splitList(careerForm.careerOpportunities),
          isFeatured: careerForm.isFeatured,
          status: careerForm.status,
        }),
      });
      setCareerModal(false);
      setCareerPreview(false);
      onNotify('Career record saved', 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save career', 'error');
    }
  }

  async function createCategory(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/learning-hub/admin/categories', accessToken, {
        method: 'POST',
        body: JSON.stringify({ name: catName }),
      });
      setCatName('');
      onNotify('Category created', 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create category', 'error');
    }
  }

  async function createSubject(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/learning-hub/admin/subjects', accessToken, {
        method: 'POST',
        body: JSON.stringify({ name: subName, code: subCode || undefined }),
      });
      setSubName('');
      setSubCode('');
      onNotify('Subject created', 'success');
      await loadAll();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create subject', 'error');
    }
  }

  if (error) return <ErrorPanel message={error} onRetry={() => void loadAll()} />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="sap-panel" style={{ padding: 14 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {(
            [
              ['RESOURCES', `Resources (${resources.length})`],
              ['COURSES', `Courses (${courses.length})`],
              ['PRACTICE_QUIZZES', `Practice Quizzes (${quizzes.length})`],
              ['PATHWAYS', `Skill Pathways (${pathways.length})`],
              ['CAREERS', `Career Discovery (${careers.length})`],
              ['REVIEW_QUEUE', `Pending Review (${reviewQueue.length})`],
              ['TAXONOMY', 'Subjects & Categories'],
              ['SCHOOL_MONITOR', 'School Activities Monitor'],
            ] as [Tab, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              className={`sap-btn sap-btn-sm ${tab === k ? 'sap-btn-primary' : 'sap-btn-secondary'}`}
              onClick={() => setTab(k)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'SCHOOL_MONITOR' && <LearningHubOverviewView accessToken={accessToken} />}

      {tab === 'RESOURCES' && (
        <div className="sap-panel">
          <div className="sap-panel-head">
            <div>
              <h2 className="sap-panel-title">Platform Learning Resources</h2>
              <div className="sap-panel-sub">Study materials, videos, notes, worksheets, and study guides published across eligible classes</div>
            </div>
            <button
              type="button"
              className="sap-btn sap-btn-primary"
              onClick={() => {
                setEditingResource(null);
                setResModal(true);
              }}
            >
              + Add Resource
            </button>
          </div>
          <div className="sap-toolbar">
            <input className="sap-input" placeholder="Search title, subject, topic…" value={resSearch} onChange={(e) => setResSearch(e.target.value)} />
            <select className="sap-select" value={resFilterType} onChange={(e) => setResFilterType(e.target.value)}>
              <option value="">All Types</option>
              <option value="STUDY_MATERIAL">Study Material</option>
              <option value="VIDEO">Video</option>
              <option value="NOTES">Notes</option>
              <option value="PDF">PDF</option>
              <option value="DOCUMENT">Document</option>
              <option value="PRESENTATION">Presentation</option>
              <option value="WORKSHEET">Worksheet</option>
              <option value="REFERENCE_LINK">Reference Link</option>
              <option value="AUDIO">Audio</option>
              <option value="IMAGE">Image</option>
              <option value="STUDY_GUIDE">Study Guide</option>
            </select>
            <select className="sap-select" value={resFilterStatus} onChange={(e) => setResFilterStatus(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="PENDING_REVIEW">Pending Review</option>
              <option value="PUBLISHED">Published</option>
              <option value="REJECTED">Rejected</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>
          {loading ? <LoadingPanel /> : resources.length === 0 ? (
            <EmptyPanel title="No learning resources yet" description="Add study materials, videos, or notes for the platform Learning Hub." />
          ) : (
            <div className="sap-table-wrap">
              <table className="sap-table">
                <thead><tr><th>Title</th><th>Type</th><th>Subject</th><th>Classes</th><th>Featured</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {resources.map((r) => (
                    <tr key={r.id}>
                      <td><strong>{r.title}</strong><div style={{ fontSize: '0.72rem', opacity: 0.7 }}>{r.topic ?? ''}</div></td>
                      <td>{r.resourceType}</td>
                      <td>{r.subjectName}</td>
                      <td>{r.targetClasses.length > 0 ? r.targetClasses.join(', ') : 'All'}</td>
                      <td>{r.isFeatured ? 'Yes' : 'No'}</td>
                      <td><Pill label={r.status} /></td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="sap-btn sap-btn-secondary sap-btn-sm"
                            onClick={() => {
                              setEditingResource(r as EditableResource);
                              setResModal(true);
                            }}
                          >
                            Edit / Preview
                          </button>
                          {r.status !== 'PUBLISHED' && (
                            <button type="button" className="sap-btn sap-btn-teal sap-btn-sm" onClick={() => void patchResource(r.id, { status: 'PUBLISHED' }, 'Resource published')}>Publish</button>
                          )}
                          <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => void patchResource(r.id, { isFeatured: !r.isFeatured }, r.isFeatured ? 'Unfeatured' : 'Featured')}>
                            {r.isFeatured ? 'Unfeature' : 'Feature'}
                          </button>
                          {r.status !== 'ARCHIVED' && (
                            <button type="button" className="sap-btn sap-btn-danger sap-btn-sm" onClick={() => void patchResource(r.id, { status: 'ARCHIVED' }, 'Resource archived')}>Archive</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'COURSES' && (
        <div className="sap-panel">
          <div className="sap-panel-head">
            <div><h2 className="sap-panel-title">Courses</h2><div className="sap-panel-sub">Structured courses with modules and lessons</div></div>
            <button type="button" className="sap-btn sap-btn-primary" onClick={() => setCourseModal(true)}>+ Create Course</button>
          </div>
          {courses.length === 0 ? <EmptyPanel title="No courses yet" description="Create a structured course with modules and lessons." /> : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {courses.map((c) => (
                <div key={c.id} style={{ border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12, padding: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div><strong>{c.title}</strong> · {c.subjectName} · {c.difficulty} <Pill label={c.status} /></div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => setModuleTarget(c)}>+ Module</button>
                      {c.status !== 'PUBLISHED' && (
                        <button type="button" className="sap-btn sap-btn-teal sap-btn-sm" onClick={() => void apiRequest(`/learning-hub/admin/courses/${c.id}/status`, accessToken, { method: 'PATCH', body: JSON.stringify({ status: 'PUBLISHED' }) }).then(() => { onNotify('Course published', 'success'); void loadAll(); })}>Publish</button>
                      )}
                    </div>
                  </div>
                  {c.modules.map((m) => (
                    <div key={m.id} style={{ marginTop: 8, paddingLeft: 14, borderLeft: '2px solid rgba(218,123,147,0.4)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.84rem', fontWeight: 700 }}>{m.title} ({m.lessons.length} lessons)</span>
                        <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => setLessonTarget({ moduleId: m.id, title: m.title })}>+ Lesson</button>
                      </div>
                      {m.lessons.map((l) => (
                        <div key={l.id} style={{ fontSize: '0.78rem', opacity: 0.85, marginTop: 3 }}>• {l.title}</div>
                      ))}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'PRACTICE_QUIZZES' && (
        <div className="sap-panel">
          <div className="sap-panel-head">
            <div><h2 className="sap-panel-title">Practice Quizzes</h2><div className="sap-panel-sub">Platform practice quizzes — strictly separate from teacher formal assessments</div></div>
            <button type="button" className="sap-btn sap-btn-primary" onClick={() => setQuizModal(true)}>+ Create Practice Quiz</button>
          </div>
          {quizzes.length === 0 ? <EmptyPanel title="No practice quizzes yet" description="Create self-paced practice quizzes with explanations." /> : (
            <div className="sap-table-wrap">
              <table className="sap-table">
                <thead><tr><th>Title</th><th>Subject</th><th>Questions</th><th>Attempts</th><th>Pass %</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {quizzes.map((q) => (
                    <tr key={q.id}>
                      <td><strong>{q.title}</strong></td><td>{q.subjectName}</td><td>{q._count.questions}</td><td>{q._count.attempts}</td><td>{q.passPercent}%</td><td><Pill label={q.status} /></td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => setActiveQuizId(q.id)}>Add Questions</button>
                          {q.status !== 'PUBLISHED' && (
                            <button type="button" className="sap-btn sap-btn-teal sap-btn-sm" onClick={() => void apiRequest(`/learning-hub/admin/practice-quizzes/${q.id}/status`, accessToken, { method: 'PATCH', body: JSON.stringify({ status: 'PUBLISHED' }) }).then(() => { onNotify('Practice quiz published', 'success'); void loadAll(); })}>Publish</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {activeQuizId && (
            <form onSubmit={(e) => void submitPracticeQuestion(e)} style={{ marginTop: 14, padding: 14, borderRadius: 12, border: '1px solid rgba(255,255,255,0.12)', display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <strong>Add Question to Selected Practice Quiz</strong>
                <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => setActiveQuizId(null)}>Close</button>
              </div>
              <input className="sap-input" required placeholder="Question text…" value={qForm.questionText} onChange={(e) => setQForm({ ...qForm, questionText: e.target.value })} />
              <div className="sap-grid-2">
                <select className="sap-select" value={qForm.questionType} onChange={(e) => setQForm({ ...qForm, questionType: e.target.value })}>
                  <option value="MULTIPLE_CHOICE">Single-Choice MCQ</option>
                  <option value="MULTIPLE_SELECT">Multiple-Select MCQ</option>
                  <option value="TRUE_FALSE">True / False</option>
                  <option value="FILL_IN_THE_BLANKS">Fill in the Blanks</option>
                  <option value="SHORT_ANSWER">Short Answer</option>
                </select>
                <input className="sap-input" placeholder="Correct answer" required value={qForm.correctAnswer} onChange={(e) => setQForm({ ...qForm, correctAnswer: e.target.value })} />
              </div>
              {qForm.questionType !== 'TRUE_FALSE' && qForm.questionType !== 'FILL_IN_THE_BLANKS' && qForm.questionType !== 'SHORT_ANSWER' && (
                <input className="sap-input" placeholder="Options (comma-separated)" value={qForm.options} onChange={(e) => setQForm({ ...qForm, options: e.target.value })} />
              )}
              <input className="sap-input" placeholder="Explanation shown after submission" value={qForm.explanation} onChange={(e) => setQForm({ ...qForm, explanation: e.target.value })} />
              <div><button type="submit" className="sap-btn sap-btn-primary sap-btn-sm">Save Question</button></div>
            </form>
          )}
        </div>
      )}

      {tab === 'PATHWAYS' && (
        <div className="sap-panel">
          <div className="sap-panel-head">
            <div><h2 className="sap-panel-title">Skill Pathways</h2><div className="sap-panel-sub">Ordered learning journeys connecting resources, practice quizzes, and projects</div></div>
            <button type="button" className="sap-btn sap-btn-primary" onClick={() => setPathwayModal(true)}>+ Create Pathway</button>
          </div>
          {pathways.length === 0 ? <EmptyPanel title="No skill pathways yet" description="Create a pathway such as Web Development with ordered learning steps." /> : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {pathways.map((pw) => (
                <div key={pw.id} style={{ border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12, padding: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div><strong>{pw.title}</strong> · {pw.categoryName} · {pw.steps.length} steps · {pw._count.progress} learners <Pill label={pw.status} /></div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => setStepTarget(pw)}>+ Step</button>
                      {pw.status !== 'PUBLISHED' && (
                        <button type="button" className="sap-btn sap-btn-teal sap-btn-sm" onClick={() => void apiRequest(`/learning-hub/admin/pathways/${pw.id}/status`, accessToken, { method: 'PATCH', body: JSON.stringify({ status: 'PUBLISHED' }) }).then(() => { onNotify('Pathway published', 'success'); void loadAll(); })}>Publish</button>
                      )}
                    </div>
                  </div>
                  <ol style={{ margin: '8px 0 0 18px', fontSize: '0.82rem', opacity: 0.9 }}>
                    {pw.steps.map((s) => <li key={s.id}>{s.title} <span style={{ opacity: 0.65 }}>({s.stepType})</span></li>)}
                  </ol>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'CAREERS' && (
        <div className="sap-panel">
          <div className="sap-panel-head">
            <div><h2 className="sap-panel-title">Career Discovery</h2><div className="sap-panel-sub">Educational career guidance records for students</div></div>
            <button type="button" className="sap-btn sap-btn-primary" onClick={() => setCareerModal(true)}>+ Add Career</button>
          </div>
          {careers.length === 0 ? <EmptyPanel title="No careers published yet" description="Add career guidance records linking subjects, skills, and pathways." /> : (
            <div className="sap-table-wrap">
              <table className="sap-table">
                <thead><tr><th>Career</th><th>Category</th><th>Skills</th><th>Subjects</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {careers.map((c) => (
                    <tr key={c.id}>
                      <td><strong>{c.title}</strong></td><td>{c.categoryName}</td>
                      <td>{c.requiredSkills.join(', ')}</td><td>{c.relatedSubjects.join(', ')}</td>
                      <td><Pill label={c.status} /></td>
                      <td>
                        {c.status !== 'PUBLISHED' && (
                          <button type="button" className="sap-btn sap-btn-teal sap-btn-sm" onClick={() => void apiRequest(`/learning-hub/admin/careers/${c.id}/status`, accessToken, { method: 'PATCH', body: JSON.stringify({ status: 'PUBLISHED' }) }).then(() => { onNotify('Career published', 'success'); void loadAll(); })}>Publish</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'REVIEW_QUEUE' && (
        <div className="sap-panel">
          <div className="sap-panel-head">
            <div><h2 className="sap-panel-title">Pending Content Review</h2><div className="sap-panel-sub">Review teacher-submitted resources before publishing platform-wide</div></div>
          </div>
          {reviewQueue.length === 0 ? <EmptyPanel title="Review queue is clear" description="Teacher submissions requesting platform approval appear here." /> : (
            <div className="sap-table-wrap">
              <table className="sap-table">
                <thead><tr><th>Title</th><th>Type</th><th>Submitted By</th><th>Subject</th><th>Submitted</th><th>Actions</th></tr></thead>
                <tbody>
                  {reviewQueue.map((r) => (
                    <tr key={r.id}>
                      <td><strong>{r.title}</strong></td><td>{r.resourceType}</td><td>{r.authorName ?? r.authorRole}</td><td>{r.subjectName}</td><td>{fmtDate(r.createdAt)}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {r.attachmentFileId && (
                            <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={() => void apiDownload(`/files/${r.attachmentFileId}/download`, accessToken, r.title)}>Preview</button>
                          )}
                          <button type="button" className="sap-btn sap-btn-primary sap-btn-sm" onClick={() => { setReviewTarget(r); setReviewAction('APPROVED'); setReviewRemarks(''); }}>Review</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'TAXONOMY' && (
        <div className="sap-grid-2">
          <div className="sap-panel">
            <h3 className="sap-panel-title">Learning Categories</h3>
            <form onSubmit={(e) => void createCategory(e)} style={{ display: 'flex', gap: 8, margin: '12px 0' }}>
              <input className="sap-input" required placeholder="Category name (e.g. STEM)" value={catName} onChange={(e) => setCatName(e.target.value)} />
              <button type="submit" className="sap-btn sap-btn-primary sap-btn-sm">Add</button>
            </form>
            {categories.map((c) => (
              <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                <div>
                  <strong>{c.name}</strong> <span style={{ opacity: 0.6, fontSize: '0.75rem' }}>({c.slug})</span>
                  {!c.isActive && <span style={{ marginLeft: 8, fontSize: '0.72rem', color: '#F0B6C5' }}>(Inactive)</span>}
                </div>
                <button
                  type="button"
                  className="sap-btn sap-btn-secondary sap-btn-sm"
                  onClick={() =>
                    void apiRequest(`/learning-hub/admin/categories/${c.id}`, accessToken, {
                      method: 'PATCH',
                      body: JSON.stringify({ name: c.name, isActive: !c.isActive }),
                    }).then(() => {
                      onNotify(`Category ${c.isActive ? 'deactivated' : 'activated'}`, 'success');
                      void loadAll();
                    })
                  }
                >
                  {c.isActive ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            ))}
          </div>
          <div className="sap-panel">
            <h3 className="sap-panel-title">Subjects</h3>
            <form onSubmit={(e) => void createSubject(e)} style={{ display: 'flex', gap: 8, margin: '12px 0' }}>
              <input className="sap-input" required placeholder="Subject name" value={subName} onChange={(e) => setSubName(e.target.value)} />
              <input className="sap-input" style={{ maxWidth: 110 }} placeholder="Code" value={subCode} onChange={(e) => setSubCode(e.target.value)} />
              <button type="submit" className="sap-btn sap-btn-primary sap-btn-sm">Add</button>
            </form>
            {subjects.map((s) => (
              <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                <div>
                  <strong>{s.name}</strong> {s.code && <span style={{ opacity: 0.6, fontSize: '0.75rem' }}>({s.code})</span>}
                  {!s.isActive && <span style={{ marginLeft: 8, fontSize: '0.72rem', color: '#F0B6C5' }}>(Inactive)</span>}
                </div>
                <button
                  type="button"
                  className="sap-btn sap-btn-secondary sap-btn-sm"
                  onClick={() =>
                    void apiRequest(`/learning-hub/admin/subjects/${s.id}`, accessToken, {
                      method: 'PATCH',
                      body: JSON.stringify({ name: s.name, code: s.code ?? undefined, isActive: !s.isActive }),
                    }).then(() => {
                      onNotify(`Subject ${s.isActive ? 'deactivated' : 'activated'}`, 'success');
                      void loadAll();
                    })
                  }
                >
                  {s.isActive ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {resModal && (
        <LearningHubResourceEditor
          accessToken={accessToken}
          editing={editingResource}
          onClose={() => {
            setResModal(false);
            setEditingResource(null);
          }}
          onSaved={loadAll}
          onNotify={onNotify}
        />
      )}

      {reviewTarget && (
        <SaModal title={`Review: ${reviewTarget.title}`} onClose={() => setReviewTarget(null)}>
          <form onSubmit={(e) => void submitReview(e)} style={{ display: 'grid', gap: 10 }}>
            <div style={{ fontSize: '0.84rem', opacity: 0.85 }}>{reviewTarget.description}</div>
            <div className="sap-field"><label>Decision</label>
              <select className="sap-select" value={reviewAction} onChange={(e) => setReviewAction(e.target.value as typeof reviewAction)}>
                <option value="APPROVED">Approve & Publish</option>
                <option value="REJECTED">Reject (Reason Required)</option>
                <option value="INFO_REQUESTED">Request Additional Info</option>
              </select>
            </div>
            <div className="sap-field"><label>Remarks</label><textarea className="sap-textarea" required={reviewAction === 'REJECTED'} value={reviewRemarks} onChange={(e) => setReviewRemarks(e.target.value)} /></div>
            <button type="submit" className="sap-btn sap-btn-primary">Submit Review</button>
          </form>
        </SaModal>
      )}

      {courseModal && (
        <SaModal title={coursePreview ? `Student Preview — ${courseForm.title || 'Course'}` : 'Create Course'} wide onClose={() => { setCourseModal(false); setCoursePreview(false); }}>
          {coursePreview ? (
            <div style={{ display: 'grid', gap: 12 }}>
              <div style={{ padding: 16, borderRadius: 14, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(18,36,39,0.72)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong>{courseForm.title || 'Untitled Course'}</strong>
                  <Pill label={courseForm.difficulty} />
                </div>
                <div style={{ fontSize: '0.8rem', color: '#9BB6BA', marginTop: 4 }}>
                  {courseForm.subjectName || 'Subject'} · {courseForm.estimatedMinutes || '—'} min · {courseForm.language || 'English'}
                </div>
                <p style={{ marginTop: 10 }}>{courseForm.shortDescription || courseForm.description}</p>
                {courseForm.skillsGained && <div style={{ fontSize: '0.82rem', color: '#8ED4CC' }}>Skills: {courseForm.skillsGained}</div>}
              </div>
              <div><button type="button" className="sap-btn sap-btn-secondary" onClick={() => setCoursePreview(false)}>Back to Editor</button></div>
            </div>
          ) : (
            <form onSubmit={(e) => void submitCourse(e)} style={{ display: 'grid', gap: 10 }}>
              <div className="sap-grid-2">
                <div className="sap-field"><label>Course Title *</label><input className="sap-input" required value={courseForm.title} onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })} /></div>
                <div className="sap-field">
                  <label>Subject *</label>
                  <input className="sap-input" list="lh-subjects-list" required value={courseForm.subjectName} onChange={(e) => setCourseForm({ ...courseForm, subjectName: e.target.value })} />
                  <datalist id="lh-subjects-list">{subjects.filter((s) => s.isActive).map((s) => <option key={s.id} value={s.name} />)}</datalist>
                </div>
                <div className="sap-field">
                  <label>Category</label>
                  <select className="sap-select" value={courseForm.categoryId} onChange={(e) => setCourseForm({ ...courseForm, categoryId: e.target.value })}>
                    <option value="">{categories.some((c) => c.isActive) ? 'Select category...' : 'No active categories — add in Subjects & Categories'}</option>
                    {categories.filter((c) => c.isActive).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="sap-field">
                  <label>Difficulty</label>
                  <select className="sap-select" value={courseForm.difficulty} onChange={(e) => setCourseForm({ ...courseForm, difficulty: e.target.value })}>
                    <option value="BEGINNER">Beginner</option><option value="INTERMEDIATE">Intermediate</option><option value="ADVANCED">Advanced</option>
                  </select>
                </div>
                <div className="sap-field"><label>Eligible Classes (comma-sep)</label><input className="sap-input" placeholder="e.g. 8, 9, 10" value={courseForm.targetClasses} onChange={(e) => setCourseForm({ ...courseForm, targetClasses: e.target.value })} /></div>
                <div className="sap-field"><label>Estimated Duration (min)</label><input type="number" className="sap-input" value={courseForm.estimatedMinutes} onChange={(e) => setCourseForm({ ...courseForm, estimatedMinutes: e.target.value })} /></div>
                <div className="sap-field"><label>Instructor / Publisher</label><input className="sap-input" placeholder="e.g. Skiilskuul Science Faculty" value={courseForm.instructorName} onChange={(e) => setCourseForm({ ...courseForm, instructorName: e.target.value })} /></div>
                <div className="sap-field"><label>Language</label><input className="sap-input" value={courseForm.language} onChange={(e) => setCourseForm({ ...courseForm, language: e.target.value })} /></div>
              </div>
              <div className="sap-field"><label>Short Description</label><input className="sap-input" value={courseForm.shortDescription} onChange={(e) => setCourseForm({ ...courseForm, shortDescription: e.target.value })} /></div>
              <div className="sap-field"><label>Detailed Description *</label><textarea className="sap-textarea" required value={courseForm.description} onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })} /></div>
              <div className="sap-grid-2">
                <div className="sap-field"><label>Prerequisites (comma-sep)</label><input className="sap-input" value={courseForm.prerequisites} onChange={(e) => setCourseForm({ ...courseForm, prerequisites: e.target.value })} /></div>
                <div className="sap-field"><label>Skills Students Will Gain (comma-sep)</label><input className="sap-input" value={courseForm.skillsGained} onChange={(e) => setCourseForm({ ...courseForm, skillsGained: e.target.value })} /></div>
              </div>
              <div className="sap-grid-2">
                <div className="sap-field"><label>Status</label><select className="sap-select" value={courseForm.status} onChange={(e) => setCourseForm({ ...courseForm, status: e.target.value })}><option value="PUBLISHED">Published</option><option value="DRAFT">Draft</option></select></div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, alignSelf: 'end', paddingBottom: 8 }}>
                  <input type="checkbox" checked={courseForm.isFeatured} onChange={(e) => setCourseForm({ ...courseForm, isFeatured: e.target.checked })} />
                  <span>Feature in Student Courses</span>
                </label>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <button type="button" className="sap-btn sap-btn-secondary" onClick={() => setCoursePreview(true)}>Preview Student View</button>
                <button type="submit" className="sap-btn sap-btn-primary">Create Course</button>
              </div>
            </form>
          )}
        </SaModal>
      )}

      {moduleTarget && (
        <SaModal title={`Add Module to ${moduleTarget.title}`} onClose={() => setModuleTarget(null)}>
          <form onSubmit={(e) => void submitModule(e)} style={{ display: 'grid', gap: 10 }}>
            <div className="sap-field"><label>Module Title *</label><input className="sap-input" required value={moduleTitle} onChange={(e) => setModuleTitle(e.target.value)} /></div>
            <button type="submit" className="sap-btn sap-btn-primary">Add Module</button>
          </form>
        </SaModal>
      )}

      {lessonTarget && (
        <SaModal title={`Add Lesson to ${lessonTarget.title}`} onClose={() => setLessonTarget(null)}>
          <form onSubmit={(e) => void submitLesson(e)} style={{ display: 'grid', gap: 10 }}>
            <div className="sap-grid-2">
              <div className="sap-field"><label>Lesson Title *</label><input className="sap-input" required value={lessonForm.title} onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })} /></div>
              <div className="sap-field"><label>Lesson Type</label><select className="sap-select" value={lessonForm.contentType} onChange={(e) => setLessonForm({ ...lessonForm, contentType: e.target.value })}><option value="NOTES">Notes / Reading</option><option value="VIDEO">Video</option><option value="PDF">PDF</option><option value="REFERENCE_LINK">External Resource</option></select></div>
            </div>
            <div className="sap-grid-2">
              <div className="sap-field"><label>Video URL (optional)</label><input className="sap-input" value={lessonForm.videoUrl} onChange={(e) => setLessonForm({ ...lessonForm, videoUrl: e.target.value })} /></div>
              <div className="sap-field"><label>Estimated Duration (min)</label><input type="number" className="sap-input" value={lessonForm.durationMinutes} onChange={(e) => setLessonForm({ ...lessonForm, durationMinutes: e.target.value })} /></div>
            </div>
            <div className="sap-field"><label>External Resource URL (optional)</label><input className="sap-input" value={lessonForm.externalUrl} onChange={(e) => setLessonForm({ ...lessonForm, externalUrl: e.target.value })} /></div>
            <div className="sap-field"><label>Lesson Content</label><textarea className="sap-textarea" value={lessonForm.contentBody} onChange={(e) => setLessonForm({ ...lessonForm, contentBody: e.target.value })} /></div>
            <button type="submit" className="sap-btn sap-btn-primary">Add Lesson</button>
          </form>
        </SaModal>
      )}

      {quizModal && (
        <SaModal title={quizPreview ? `Student Preview — ${quizForm.title || 'Practice Quiz'}` : 'Create Practice Quiz'} wide onClose={() => { setQuizModal(false); setQuizPreview(false); }}>
          {quizPreview ? (
            <div style={{ display: 'grid', gap: 12 }}>
              <div style={{ padding: 16, borderRadius: 14, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(18,36,39,0.72)' }}>
                <strong>{quizForm.title || 'Untitled Practice Quiz'}</strong>
                <div style={{ fontSize: '0.8rem', color: '#9BB6BA', marginTop: 4 }}>
                  {quizForm.subjectName || 'Subject'} · {quizForm.durationMinutes || 15} min · Pass {quizForm.passPercent || 60}% · Max {quizForm.maxAttempts || 5} attempts
                </div>
                {quizForm.description && <p style={{ marginTop: 8 }}>{quizForm.description}</p>}
                {quizForm.instructions && <p style={{ fontSize: '0.84rem', color: '#CBE0E2' }}>Instructions: {quizForm.instructions}</p>}
              </div>
              <div><button type="button" className="sap-btn sap-btn-secondary" onClick={() => setQuizPreview(false)}>Back to Editor</button></div>
            </div>
          ) : (
            <form onSubmit={(e) => void submitQuiz(e)} style={{ display: 'grid', gap: 10 }}>
              <div className="sap-grid-2">
                <div className="sap-field"><label>Quiz Title *</label><input className="sap-input" required value={quizForm.title} onChange={(e) => setQuizForm({ ...quizForm, title: e.target.value })} /></div>
                <div className="sap-field"><label>Subject *</label><input className="sap-input" list="lh-subjects-list" required value={quizForm.subjectName} onChange={(e) => setQuizForm({ ...quizForm, subjectName: e.target.value })} /></div>
                <div className="sap-field"><label>Topic</label><input className="sap-input" value={quizForm.topic} onChange={(e) => setQuizForm({ ...quizForm, topic: e.target.value })} /></div>
                <div className="sap-field"><label>Difficulty</label><select className="sap-select" value={quizForm.difficulty} onChange={(e) => setQuizForm({ ...quizForm, difficulty: e.target.value })}><option value="BEGINNER">Beginner</option><option value="INTERMEDIATE">Intermediate</option><option value="ADVANCED">Advanced</option></select></div>
                <div className="sap-field"><label>Duration (min)</label><input type="number" className="sap-input" value={quizForm.durationMinutes} onChange={(e) => setQuizForm({ ...quizForm, durationMinutes: e.target.value })} /></div>
                <div className="sap-field"><label>Pass %</label><input type="number" className="sap-input" value={quizForm.passPercent} onChange={(e) => setQuizForm({ ...quizForm, passPercent: e.target.value })} /></div>
                <div className="sap-field"><label>Total Marks</label><input type="number" className="sap-input" value={quizForm.totalMarks} onChange={(e) => setQuizForm({ ...quizForm, totalMarks: e.target.value })} /></div>
                <div className="sap-field"><label>Attempts Allowed</label><input type="number" className="sap-input" value={quizForm.maxAttempts} onChange={(e) => setQuizForm({ ...quizForm, maxAttempts: e.target.value })} /></div>
              </div>
              <div className="sap-field"><label>Description</label><textarea className="sap-textarea" rows={2} value={quizForm.description} onChange={(e) => setQuizForm({ ...quizForm, description: e.target.value })} /></div>
              <div className="sap-field"><label>Instructions</label><textarea className="sap-textarea" rows={2} value={quizForm.instructions} onChange={(e) => setQuizForm({ ...quizForm, instructions: e.target.value })} /></div>
              <div className="sap-grid-2">
                <div className="sap-field"><label>Eligible Classes (comma-sep)</label><input className="sap-input" placeholder="e.g. 8, 9, 10" value={quizForm.targetClasses} onChange={(e) => setQuizForm({ ...quizForm, targetClasses: e.target.value })} /></div>
                <div className="sap-field"><label>Initial Status</label><select className="sap-select" value={quizForm.status} onChange={(e) => setQuizForm({ ...quizForm, status: e.target.value })}><option value="DRAFT">Draft (add questions first)</option><option value="PUBLISHED">Published</option></select></div>
              </div>
              <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}><input type="checkbox" checked={quizForm.randomizeQuestions} onChange={(e) => setQuizForm({ ...quizForm, randomizeQuestions: e.target.checked })} /><span>Randomize Questions</span></label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}><input type="checkbox" checked={quizForm.showExplanations} onChange={(e) => setQuizForm({ ...quizForm, showExplanations: e.target.checked })} /><span>Show Explanations After Submission</span></label>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <button type="button" className="sap-btn sap-btn-secondary" onClick={() => setQuizPreview(true)}>Preview Student View</button>
                <button type="submit" className="sap-btn sap-btn-primary">Create Practice Quiz</button>
              </div>
            </form>
          )}
        </SaModal>
      )}

      {pathwayModal && (
        <SaModal title={pathwayPreview ? `Student Preview — ${pathwayForm.title || 'Skill Pathway'}` : 'Create Skill Pathway'} wide onClose={() => { setPathwayModal(false); setPathwayPreview(false); }}>
          {pathwayPreview ? (
            <div style={{ display: 'grid', gap: 12 }}>
              <div style={{ padding: 16, borderRadius: 14, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(18,36,39,0.72)' }}>
                <strong>{pathwayForm.title || 'Untitled Pathway'}</strong>
                <div style={{ fontSize: '0.8rem', color: '#9BB6BA', marginTop: 4 }}>{pathwayForm.categoryName} · {pathwayForm.difficulty} · {pathwayForm.estimatedMinutes} min</div>
                <p style={{ marginTop: 8 }}>{pathwayForm.description}</p>
                {pathwayForm.skillsGained && <div style={{ fontSize: '0.82rem', color: '#8ED4CC' }}>Skills: {pathwayForm.skillsGained}</div>}
              </div>
              <div><button type="button" className="sap-btn sap-btn-secondary" onClick={() => setPathwayPreview(false)}>Back to Editor</button></div>
            </div>
          ) : (
            <form onSubmit={(e) => void submitPathway(e)} style={{ display: 'grid', gap: 10 }}>
              <div className="sap-grid-2">
                <div className="sap-field"><label>Pathway Title *</label><input className="sap-input" required value={pathwayForm.title} onChange={(e) => setPathwayForm({ ...pathwayForm, title: e.target.value })} /></div>
                <div className="sap-field"><label>Category *</label><input className="sap-input" required value={pathwayForm.categoryName} onChange={(e) => setPathwayForm({ ...pathwayForm, categoryName: e.target.value })} /></div>
                <div className="sap-field"><label>Difficulty</label><select className="sap-select" value={pathwayForm.difficulty} onChange={(e) => setPathwayForm({ ...pathwayForm, difficulty: e.target.value })}><option value="BEGINNER">Beginner</option><option value="INTERMEDIATE">Intermediate</option><option value="ADVANCED">Advanced</option></select></div>
                <div className="sap-field"><label>Estimated Duration (min)</label><input type="number" className="sap-input" value={pathwayForm.estimatedMinutes} onChange={(e) => setPathwayForm({ ...pathwayForm, estimatedMinutes: e.target.value })} /></div>
                <div className="sap-field"><label>Target Classes (comma-sep)</label><input className="sap-input" placeholder="e.g. 8, 9, 10" value={pathwayForm.targetClasses} onChange={(e) => setPathwayForm({ ...pathwayForm, targetClasses: e.target.value })} /></div>
                <div className="sap-field"><label>Skills Gained (comma-sep)</label><input className="sap-input" value={pathwayForm.skillsGained} onChange={(e) => setPathwayForm({ ...pathwayForm, skillsGained: e.target.value })} /></div>
              </div>
              <div className="sap-field"><label>Description *</label><textarea className="sap-textarea" required rows={2} value={pathwayForm.description} onChange={(e) => setPathwayForm({ ...pathwayForm, description: e.target.value })} /></div>
              <div className="sap-field"><label>Detailed Overview</label><textarea className="sap-textarea" rows={3} value={pathwayForm.detailedOverview} onChange={(e) => setPathwayForm({ ...pathwayForm, detailedOverview: e.target.value })} /></div>
              <div className="sap-grid-2">
                <div className="sap-field"><label>Status</label><select className="sap-select" value={pathwayForm.status} onChange={(e) => setPathwayForm({ ...pathwayForm, status: e.target.value })}><option value="PUBLISHED">Published</option><option value="DRAFT">Draft</option></select></div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, alignSelf: 'end', paddingBottom: 8 }}><input type="checkbox" checked={pathwayForm.isFeatured} onChange={(e) => setPathwayForm({ ...pathwayForm, isFeatured: e.target.checked })} /><span>Feature Pathway</span></label>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <button type="button" className="sap-btn sap-btn-secondary" onClick={() => setPathwayPreview(true)}>Preview Student View</button>
                <button type="submit" className="sap-btn sap-btn-primary">Create Pathway</button>
              </div>
            </form>
          )}
        </SaModal>
      )}

      {stepTarget && (
        <SaModal title={`Add Step to ${stepTarget.title}`} onClose={() => setStepTarget(null)}>
          <form onSubmit={(e) => void submitStep(e)} style={{ display: 'grid', gap: 10 }}>
            <div className="sap-field"><label>Step Title *</label><input className="sap-input" required value={stepForm.title} onChange={(e) => setStepForm({ ...stepForm, title: e.target.value })} /></div>
            <div className="sap-field"><label>Type</label>
              <select className="sap-select" value={stepForm.stepType} onChange={(e) => setStepForm({ ...stepForm, stepType: e.target.value })}>
                <option value="RESOURCE">Resource</option>
                <option value="COURSE">Course</option>
                <option value="PRACTICE_QUIZ">Practice Quiz</option>
                <option value="PROJECT">Project</option>
                <option value="TASK">Task</option>
              </select>
            </div>
            {stepForm.stepType === 'RESOURCE' && (
              <div className="sap-field"><label>Link Resource (optional)</label>
                <select className="sap-select" value={stepForm.resourceId} onChange={(e) => setStepForm({ ...stepForm, resourceId: e.target.value })}>
                  <option value="">None</option>
                  {resources.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
                </select>
              </div>
            )}
            {stepForm.stepType === 'COURSE' && (
              <div className="sap-field"><label>Link Course (optional)</label>
                <select className="sap-select" value={stepForm.courseId} onChange={(e) => setStepForm({ ...stepForm, courseId: e.target.value })}>
                  <option value="">None</option>
                  {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
              </div>
            )}
            {stepForm.stepType === 'PRACTICE_QUIZ' && (
              <div className="sap-field"><label>Link Practice Quiz</label>
                <select className="sap-select" value={stepForm.practiceQuizId} onChange={(e) => setStepForm({ ...stepForm, practiceQuizId: e.target.value })}>
                  <option value="">None</option>
                  {quizzes.map((q) => <option key={q.id} value={q.id}>{q.title}</option>)}
                </select>
              </div>
            )}
            <div className="sap-field"><label>Learning Objective</label><input className="sap-input" value={stepForm.learningObjective} onChange={(e) => setStepForm({ ...stepForm, learningObjective: e.target.value })} /></div>
            <div className="sap-field"><label>External Learning Link (optional)</label><input className="sap-input" placeholder="https://..." value={stepForm.externalUrl} onChange={(e) => setStepForm({ ...stepForm, externalUrl: e.target.value })} /></div>
            <div className="sap-field"><label>Description</label><textarea className="sap-textarea" value={stepForm.description} onChange={(e) => setStepForm({ ...stepForm, description: e.target.value })} /></div>
            <button type="submit" className="sap-btn sap-btn-primary">Add Step</button>
          </form>
        </SaModal>
      )}

      {careerModal && (
        <SaModal title={careerPreview ? `Student Preview — ${careerForm.title || 'Career'}` : 'Create Career Record'} wide onClose={() => { setCareerModal(false); setCareerPreview(false); }}>
          {careerPreview ? (
            <div style={{ display: 'grid', gap: 12 }}>
              <div style={{ padding: 16, borderRadius: 14, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(18,36,39,0.72)' }}>
                <strong>{careerForm.title || 'Untitled Career'}</strong>
                <div style={{ fontSize: '0.8rem', color: '#9BB6BA', marginTop: 4 }}>{careerForm.categoryName}</div>
                <p style={{ marginTop: 8 }}>{careerForm.summary}</p>
                <p style={{ fontSize: '0.86rem', color: '#CBE0E2' }}>{careerForm.description}</p>
                {careerForm.requiredSkills && <div style={{ fontSize: '0.82rem', color: '#8ED4CC' }}>Skills: {careerForm.requiredSkills}</div>}
              </div>
              <div><button type="button" className="sap-btn sap-btn-secondary" onClick={() => setCareerPreview(false)}>Back to Editor</button></div>
            </div>
          ) : (
            <form onSubmit={(e) => void submitCareer(e)} style={{ display: 'grid', gap: 10 }}>
              <div className="sap-grid-2">
                <div className="sap-field"><label>Career Title *</label><input className="sap-input" required value={careerForm.title} onChange={(e) => setCareerForm({ ...careerForm, title: e.target.value })} /></div>
                <div className="sap-field"><label>Category *</label><input className="sap-input" required value={careerForm.categoryName} onChange={(e) => setCareerForm({ ...careerForm, categoryName: e.target.value })} /></div>
              </div>
              <div className="sap-field"><label>Summary *</label><input className="sap-input" required value={careerForm.summary} onChange={(e) => setCareerForm({ ...careerForm, summary: e.target.value })} /></div>
              <div className="sap-field"><label>Detailed Description *</label><textarea className="sap-textarea" required value={careerForm.description} onChange={(e) => setCareerForm({ ...careerForm, description: e.target.value })} /></div>
              <div className="sap-grid-2">
                <div className="sap-field"><label>Responsibilities (comma-sep)</label><input className="sap-input" value={careerForm.responsibilities} onChange={(e) => setCareerForm({ ...careerForm, responsibilities: e.target.value })} /></div>
                <div className="sap-field"><label>Required Skills (comma-sep)</label><input className="sap-input" value={careerForm.requiredSkills} onChange={(e) => setCareerForm({ ...careerForm, requiredSkills: e.target.value })} /></div>
                <div className="sap-field"><label>Recommended Subjects (comma-sep)</label><input className="sap-input" value={careerForm.relatedSubjects} onChange={(e) => setCareerForm({ ...careerForm, relatedSubjects: e.target.value })} /></div>
                <div className="sap-field"><label>Education Pathways (comma-sep)</label><input className="sap-input" value={careerForm.educationPathways} onChange={(e) => setCareerForm({ ...careerForm, educationPathways: e.target.value })} /></div>
                <div className="sap-field"><label>Suggested Projects (comma-sep)</label><input className="sap-input" value={careerForm.suggestedProjects} onChange={(e) => setCareerForm({ ...careerForm, suggestedProjects: e.target.value })} /></div>
                <div className="sap-field"><label>Relevant Certifications (comma-sep)</label><input className="sap-input" value={careerForm.certifications} onChange={(e) => setCareerForm({ ...careerForm, certifications: e.target.value })} /></div>
              </div>
              <div className="sap-grid-2">
                <div className="sap-field"><label>Status</label><select className="sap-select" value={careerForm.status} onChange={(e) => setCareerForm({ ...careerForm, status: e.target.value })}><option value="PUBLISHED">Published</option><option value="DRAFT">Draft</option></select></div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, alignSelf: 'end', paddingBottom: 8 }}><input type="checkbox" checked={careerForm.isFeatured} onChange={(e) => setCareerForm({ ...careerForm, isFeatured: e.target.checked })} /><span>Feature Career</span></label>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <button type="button" className="sap-btn sap-btn-secondary" onClick={() => setCareerPreview(true)}>Preview Student View</button>
                <button type="submit" className="sap-btn sap-btn-primary">Save Career</button>
              </div>
            </form>
          )}
        </SaModal>
      )}
    </div>
  );
}
