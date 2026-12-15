import type { Prisma } from '@prisma/client';
import type { JciLaunchPrefill } from './jciLaunchJwt';

const JCI_LOGO_OBJECT_KEY =
  'invitation/shared/images/templates/ORGANIZATION_01_OFFICIAL/logo.webp';
const JCI_DEFAULT_MUSIC = {
  trackId: '7e718468-fe68-4903-8cda-3a7ab613483b',
  objectKey: 'invitation/shared/music/general/7915ed06-84da-4a1d-aee9-3bae103fccf7.mp3',
  title: 'JCI Creed Song',
};
const JCI_ACCENT = '#0097D7';

function readText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function parseEventDate(startsAt: unknown): Date | null {
  const text = readText(startsAt);
  if (!text) return null;
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function buildJciPartnerInvitationBaseData(): Record<string, unknown> {
  return {
    conceptType: 'ORGANIZATION',
    visualTemplateId: 'ORGANIZATION_02_JCI',
    templateType: 'FULL',
    organization: {
      presetId: 'JCI',
      name: '',
      englishName: '',
      englishFullName: '',
      logo: JCI_LOGO_OBJECT_KEY,
      accentColor: JCI_ACCENT,
    },
    music: {
      enabled: true,
      sourceType: 'SHARED',
      trackId: JCI_DEFAULT_MUSIC.trackId,
      musicKey: JCI_DEFAULT_MUSIC.trackId,
      fileUrl: JCI_DEFAULT_MUSIC.objectKey,
      fileKey: JCI_DEFAULT_MUSIC.objectKey,
      title: JCI_DEFAULT_MUSIC.title,
      loop: true,
      startAtSeconds: 0,
    },
  };
}

export function applyJciPrefillToInvitationFields(prefill: JciLaunchPrefill): {
  title: string | null;
  eventDate: Date | null;
  locationText: string | null;
  message: string | null;
  dataPatch: Prisma.InputJsonValue;
} {
  const base = buildJciPartnerInvitationBaseData();
  const organization = { ...(base.organization as Record<string, unknown>) };
  const groupName = readText(prefill.groupName);
  if (groupName) {
    organization.name = groupName;
  }

  const title = readText(prefill.title) || null;
  const locationText = readText(prefill.place) || null;
  const message = readText(prefill.description) || null;
  const eventDate = parseEventDate(prefill.startsAt);

  return {
    title,
    eventDate,
    locationText,
    message,
    dataPatch: {
      ...base,
      organization,
    } as Prisma.InputJsonValue,
  };
}