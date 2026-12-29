import { PostModerationStatus, VisibilityScope } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';

export const SHARED_MARKER_PREFIX = '[[SKILLSKUUL_SHARE:';
export const SHARED_MARKER_SUFFIX = ']]';

export type SharedEntityType = 'POST' | 'REEL' | 'STORY';

export interface SharedContentMarker {
  entityType: SharedEntityType;
  entityId: string;
  note?: string;
}

export interface ResolvedSharedContent {
  available: boolean;
  entityType: SharedEntityType;
  entityId: string;
  note?: string;
  reason?: string;
  authorId?: string;
  authorName?: string;
  authorUsername?: string | null;
  authorAvatarFileId?: string | null;
  authorSchool?: string | null;
  captionPreview?: string;
  thumbnailFileId?: string | null;
  isVideo?: boolean;
  isAudio?: boolean;
  mediaCount?: number;
  postType?: string;
  storyType?: string;
  backgroundStyle?: string | null;
  textColor?: string | null;
  createdAt?: Date;
  expiresAt?: Date;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function encodeSharedMessage(marker: SharedContentMarker): string {
  const payload: SharedContentMarker = {
    entityType: marker.entityType,
    entityId: marker.entityId,
    ...(marker.note?.trim() ? { note: marker.note.trim().slice(0, 500) } : {}),
  };
  return `${SHARED_MARKER_PREFIX}${JSON.stringify(payload)}${SHARED_MARKER_SUFFIX}`;
}

export function parseSharedMessage(content: string | null | undefined): SharedContentMarker | null {
  if (
    !content ||
    !content.startsWith(SHARED_MARKER_PREFIX) ||
    !content.endsWith(SHARED_MARKER_SUFFIX)
  ) {
    return null;
  }
  const raw = content.slice(
    SHARED_MARKER_PREFIX.length,
    content.length - SHARED_MARKER_SUFFIX.length,
  );
  try {
    const parsed = JSON.parse(raw) as Partial<SharedContentMarker>;
    if (
      (parsed.entityType === 'POST' ||
        parsed.entityType === 'REEL' ||
        parsed.entityType === 'STORY') &&
      typeof parsed.entityId === 'string' &&
      UUID_RE.test(parsed.entityId)
    ) {
      return {
        entityType: parsed.entityType,
        entityId: parsed.entityId,
        note: typeof parsed.note === 'string' ? parsed.note : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function formatSharedPreviewLabel(marker: SharedContentMarker): string {
  const base =
    marker.entityType === 'REEL'
      ? 'Shared a reel'
      : marker.entityType === 'STORY'
        ? 'Shared a story'
        : 'Shared a post';
  return marker.note?.trim() ? `${base}: ${marker.note.trim()}` : base;
}

async function isBlockedEitherWay(
  prisma: PrismaService,
  userA: string,
  userB: string,
): Promise<boolean> {
  if (userA === userB) return false;
  const block = await prisma.userBlock.findFirst({
    where: {
      OR: [
        { blockerId: userA, blockedId: userB },
        { blockerId: userB, blockedId: userA },
      ],
    },
    select: { id: true },
  });
  return Boolean(block);
}

async function canViewerSeeAuthorContent(
  prisma: PrismaService,
  viewerId: string,
  viewerSchoolId: string | null,
  authorId: string,
  contentSchoolId: string | null,
  visibility: VisibilityScope,
): Promise<boolean> {
  if (viewerId === authorId) return true;
  if (await isBlockedEitherWay(prisma, viewerId, authorId)) return false;

  const authorProfile = await prisma.studentProfile.findUnique({
    where: { userId: authorId },
    select: { profileVisibility: true, schoolId: true },
  });

  if (
    visibility === VisibilityScope.PRIVATE ||
    authorProfile?.profileVisibility === VisibilityScope.PRIVATE
  ) {
    const follows = await prisma.socialFollow.findUnique({
      where: { followerId_followingId: { followerId: viewerId, followingId: authorId } },
      select: { id: true },
    });
    return Boolean(follows);
  }

  if (visibility === VisibilityScope.SCHOOL) {
    const effectiveSchoolId = contentSchoolId ?? authorProfile?.schoolId ?? null;
    if (effectiveSchoolId && viewerSchoolId && effectiveSchoolId !== viewerSchoolId) {
      return false;
    }
  }
  return true;
}

export async function resolveSharedContentForViewer(
  prisma: PrismaService,
  viewerId: string,
  viewerSchoolId: string | null,
  marker: SharedContentMarker,
): Promise<ResolvedSharedContent> {
  const unavailable = (reason = 'This content is no longer available.'): ResolvedSharedContent => ({
    available: false,
    entityType: marker.entityType,
    entityId: marker.entityId,
    note: marker.note,
    reason,
  });

  if (marker.entityType === 'POST') {
    const post = await prisma.socialPost.findUnique({ where: { id: marker.entityId } });
    if (
      !post ||
      post.deletedAt ||
      post.isArchived ||
      post.isDraft ||
      post.moderationStatus !== PostModerationStatus.ACTIVE
    ) {
      return unavailable();
    }
    const allowed = await canViewerSeeAuthorContent(
      prisma,
      viewerId,
      viewerSchoolId,
      post.authorId,
      post.schoolId,
      post.visibility,
    );
    if (!allowed) return unavailable();

    const [author, school, firstFile] = await Promise.all([
      prisma.user.findUnique({
        where: { id: post.authorId },
        select: {
          fullName: true,
          profilePictureFileId: true,
          studentProfile: { select: { username: true } },
        },
      }),
      post.schoolId
        ? prisma.school.findUnique({ where: { id: post.schoolId }, select: { name: true } })
        : Promise.resolve(null),
      post.mediaFileIds[0] && UUID_RE.test(post.mediaFileIds[0])
        ? prisma.storedFile.findUnique({
            where: { id: post.mediaFileIds[0] },
            select: { id: true, mimeType: true },
          })
        : Promise.resolve(null),
    ]);

    return {
      available: true,
      entityType: 'POST',
      entityId: post.id,
      note: marker.note,
      authorId: post.authorId,
      authorName: author?.fullName ?? 'Student',
      authorUsername: author?.studentProfile?.username ?? null,
      authorAvatarFileId: author?.profilePictureFileId ?? null,
      authorSchool: school?.name ?? null,
      captionPreview: (post.content ?? '').slice(0, 140),
      thumbnailFileId: firstFile?.id ?? null,
      isVideo: firstFile ? firstFile.mimeType.startsWith('video/') : post.postType === 'VIDEO',
      isAudio: firstFile ? firstFile.mimeType.startsWith('audio/') : post.postType === 'AUDIO',
      mediaCount: post.mediaFileIds.length,
      postType: post.postType,
      createdAt: post.createdAt,
    };
  }

  if (marker.entityType === 'REEL') {
    const reel = await prisma.socialReel.findUnique({ where: { id: marker.entityId } });
    if (
      !reel ||
      reel.deletedAt ||
      reel.isArchived ||
      reel.moderationStatus !== PostModerationStatus.ACTIVE
    ) {
      return unavailable();
    }
    const allowed = await canViewerSeeAuthorContent(
      prisma,
      viewerId,
      viewerSchoolId,
      reel.authorId,
      reel.schoolId,
      reel.visibility,
    );
    if (!allowed) return unavailable();

    const [author, school] = await Promise.all([
      prisma.user.findUnique({
        where: { id: reel.authorId },
        select: {
          fullName: true,
          profilePictureFileId: true,
          studentProfile: { select: { username: true } },
        },
      }),
      reel.schoolId
        ? prisma.school.findUnique({ where: { id: reel.schoolId }, select: { name: true } })
        : Promise.resolve(null),
    ]);

    return {
      available: true,
      entityType: 'REEL',
      entityId: reel.id,
      note: marker.note,
      authorId: reel.authorId,
      authorName: author?.fullName ?? 'Student',
      authorUsername: author?.studentProfile?.username ?? null,
      authorAvatarFileId: author?.profilePictureFileId ?? null,
      authorSchool: school?.name ?? null,
      captionPreview: (reel.caption ?? 'Watch this reel').slice(0, 140),
      thumbnailFileId: reel.coverFileId || reel.videoFileId,
      isVideo: !reel.coverFileId,
      isAudio: false,
      mediaCount: 1,
      createdAt: reel.createdAt,
    };
  }

  // STORY
  const story = await prisma.socialStory.findUnique({ where: { id: marker.entityId } });
  if (
    !story ||
    story.deletedAt ||
    story.isArchived ||
    story.moderationStatus !== PostModerationStatus.ACTIVE ||
    story.expiresAt <= new Date()
  ) {
    return unavailable('This content is no longer available.');
  }
  const allowed = await canViewerSeeAuthorContent(
    prisma,
    viewerId,
    viewerSchoolId,
    story.authorId,
    story.schoolId,
    story.visibility,
  );
  if (!allowed) return unavailable();

  const [author, school] = await Promise.all([
    prisma.user.findUnique({
      where: { id: story.authorId },
      select: {
        fullName: true,
        profilePictureFileId: true,
        studentProfile: { select: { username: true } },
      },
    }),
    story.schoolId
      ? prisma.school.findUnique({ where: { id: story.schoolId }, select: { name: true } })
      : Promise.resolve(null),
  ]);

  return {
    available: true,
    entityType: 'STORY',
    entityId: story.id,
    note: marker.note,
    authorId: story.authorId,
    authorName: author?.fullName ?? 'Student',
    authorUsername: author?.studentProfile?.username ?? null,
    authorAvatarFileId: author?.profilePictureFileId ?? null,
    authorSchool: school?.name ?? null,
    captionPreview: (story.textContent ?? 'View active story').slice(0, 140),
    thumbnailFileId: story.mediaFileId ?? null,
    isVideo: story.storyType === 'VIDEO',
    isAudio: false,
    mediaCount: story.mediaFileId ? 1 : 0,
    storyType: story.storyType,
    backgroundStyle: story.backgroundStyle,
    textColor: story.textColor,
    createdAt: story.createdAt,
    expiresAt: story.expiresAt,
  };
}
