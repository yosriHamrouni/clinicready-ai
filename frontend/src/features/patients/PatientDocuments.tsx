import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { CircleAlert, CircleCheck, CircleDashed, FileText } from 'lucide-react';
import { ApiError } from '../../api/client';
import { documentsApi } from '../../api/endpoints/documents';
import {
  DOCUMENT_CATEGORIES,
  DOCUMENT_SOURCES,
  METADATA_FIELDS,
  type DocumentCategory,
  type DocumentMetadata,
  type DocumentSource,
  type ExtractionStatus,
  type MetadataFieldKey,
  type MetadataFields,
  type PatientDocument,
} from '../../api/types';
import { useAuth } from '../../auth/useAuth';
import { LoadingSkeleton } from '../../components/LoadingSkeleton';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { formatDateTime } from '../../lib/dates';
import { strings } from '../../lib/strings';
import { cn } from '../../lib/utils';

const t = strings.documents;
const DATE_FIELDS: ReadonlySet<MetadataFieldKey> = new Set(['documentDate', 'expiryDate']);
const MAX_LENGTH = 200;
const SELECT_CLASS = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm';

const STATUS_TONE: Record<PatientDocument['status'], string> = {
  UPLOADED: 'border-transparent bg-muted text-muted-foreground',
  NEEDS_REVIEW: 'border-transparent bg-todo-soft text-todo',
  VERIFIED: 'border-transparent bg-ready-soft text-ready',
  REJECTED: 'border-transparent bg-destructive-soft text-destructive',
};

// Icon + text: extraction state is never conveyed by colour alone.
const EXTRACTION_ICON: Record<ExtractionStatus, typeof CircleCheck> = {
  PENDING: CircleDashed,
  EXTRACTED: CircleCheck,
  EXTRACTION_FAILED: CircleAlert,
};

/** The patient's uploaded documents with their status, a file preview and correctable fields. */
export function PatientDocuments({ patientId }: { patientId: string }) {
  const documents = useQuery({
    queryKey: ['documents', { patientId }],
    queryFn: () => documentsApi.listForPatient(patientId),
  });
  // ?document=<id> preselects an evidence document linked from a readiness check.
  const [params] = useSearchParams();
  const [selectedId, setSelectedId] = useState<string | null>(params.get('document'));
  const { hasRole } = useAuth();
  // Mirrors DOCUMENT_UPLOAD and DOCUMENT_REVIEW on the API: practitioners only read and correct fields.
  const isFrontDesk = hasRole('RECEPTIONIST') || hasRole('CLINIC_MANAGER');

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {isFrontDesk && <UploadForm patientId={patientId} onUploaded={setSelectedId} />}
        {documents.isPending ? (
          <LoadingSkeleton />
        ) : documents.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {t.loadError}
          </p>
        ) : documents.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.empty}</p>
        ) : (
          <DocumentsWorkspace
            documents={documents.data}
            selectedId={selectedId ?? documents.data[0]!.id}
            onSelect={setSelectedId}
            canReview={isFrontDesk}
          />
        )}
      </CardContent>
    </Card>
  );
}

function DocumentsWorkspace({
  documents,
  selectedId,
  onSelect,
  canReview,
}: {
  documents: PatientDocument[];
  selectedId: string;
  onSelect: (id: string) => void;
  canReview: boolean;
}) {
  const selected = documents.find((d) => d.id === selectedId) ?? documents[0]!;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <ul aria-label={t.list} className="space-y-2">
        {documents.map((d) => (
          <li key={d.id}>
            <button
              type="button"
              aria-pressed={d.id === selected.id}
              onClick={() => onSelect(d.id)}
              className={cn(
                'flex w-full flex-col gap-2 rounded-md border p-3 text-left text-sm hover:bg-muted',
                d.id === selected.id ? 'border-primary bg-primary-soft' : 'border-border bg-card',
              )}
            >
              <span className="flex items-center gap-2 font-medium">
                <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                {strings.documentCategories[d.category]} · {t.version(d.version)}
              </span>
              <span className="break-all text-muted-foreground">{d.originalFilename}</span>
              <span className="text-xs text-muted-foreground">
                {t.uploadedOn(formatDateTime(d.uploadedAt))}
              </span>
              <span className="flex flex-wrap gap-2">
                <Badge className={STATUS_TONE[d.status]}>{t.statuses[d.status]}</Badge>
                <ExtractionBadge status={d.extractionStatus} />
              </span>
            </button>
          </li>
        ))}
      </ul>
      {/* Re-mount when another document is chosen so the form draft starts clean. */}
      <DocumentDetail key={selected.id} document={selected} canReview={canReview} />
    </div>
  );
}

function ExtractionBadge({ status }: { status: ExtractionStatus }) {
  const Icon = EXTRACTION_ICON[status];
  return (
    <Badge variant="outline">
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {t.extraction[status]}
    </Badge>
  );
}

function DocumentDetail({
  document: d,
  canReview,
}: {
  document: PatientDocument;
  canReview: boolean;
}) {
  const metadata = useQuery({
    queryKey: ['document-metadata', d.id],
    queryFn: () => documentsApi.metadata(d.id),
  });

  return (
    <div className="space-y-6">
      <Preview document={d} />
      <ReviewSection document={d} canReview={canReview} />
      <section aria-labelledby={`meta-${d.id}`} className="space-y-3">
        <h3 id={`meta-${d.id}`} className="text-base font-semibold">
          {t.metadataTitle}
        </h3>
        <p className="text-sm text-muted-foreground">{t.metadataHint}</p>
        {metadata.isPending ? (
          <LoadingSkeleton />
        ) : metadata.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {t.metadataLoadError}
          </p>
        ) : (
          <MetadataForm documentId={d.id} saved={metadata.data} />
        )}
      </section>
    </div>
  );
}

function Preview({ document: d }: { document: PatientDocument }) {
  const url = documentsApi.contentUrl(d.id);
  const title = `${t.preview} : ${d.originalFilename}`;
  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-md border border-border bg-muted">
        {d.contentType.startsWith('image/') ? (
          <img src={url} alt={title} className="mx-auto max-h-[28rem] object-contain" />
        ) : d.contentType === 'application/pdf' ? (
          <iframe title={title} src={url} className="h-[28rem] w-full" />
        ) : (
          <p className="p-4 text-sm text-muted-foreground">{t.previewFallback}</p>
        )}
      </div>
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="text-sm text-primary hover:underline"
      >
        {t.openFile}
      </a>
    </div>
  );
}

/** Front-desk upload. The API judges the file type by content and enforces the size limit. */
function UploadForm({
  patientId,
  onUploaded,
}: {
  patientId: string;
  onUploaded: (id: string) => void;
}) {
  const id = useId();
  const queryClient = useQueryClient();
  // ?upload=INSURANCE_CARD comes from a missing item on the appointment checklist.
  const [params] = useSearchParams();
  const requested = DOCUMENT_CATEGORIES.find((c) => c === params.get('upload'));
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!requested) return;
    fileInput.current?.scrollIntoView({ block: 'center' });
    fileInput.current?.focus();
  }, [requested]);
  const [file, setFile] = useState<File | null>(null);
  const [category, setCategory] = useState<DocumentCategory | ''>(requested ?? '');
  const [source, setSource] = useState<DocumentSource>('STAFF_UPLOAD');
  const [fileInputKey, setFileInputKey] = useState(0); // remount clears the chosen file
  const upload = useMutation({
    mutationFn: () => documentsApi.upload(patientId, file!, category as DocumentCategory, source),
    onSuccess: (created) => {
      setFile(null);
      setCategory('');
      setFileInputKey((k) => k + 1);
      onUploaded(created.id);
      void queryClient.invalidateQueries({ queryKey: ['documents', { patientId }] });
      void queryClient.invalidateQueries({ queryKey: ['readiness'] });
    },
  });
  const errorCode = upload.error instanceof ApiError ? upload.error.code : undefined;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (file && category) upload.mutate();
  };

  return (
    <form
      aria-label={t.upload.title}
      onSubmit={onSubmit}
      className="space-y-3 rounded-md border border-border p-4"
    >
      <h3 className="text-base font-semibold">{t.upload.title}</h3>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor={`${id}-file`}>{t.upload.file}</Label>
          <Input
            key={fileInputKey}
            ref={fileInput}
            id={`${id}-file`}
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            onChange={(e) => {
              upload.reset();
              setFile(e.target.files?.[0] ?? null);
            }}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-category`}>{t.upload.category}</Label>
          <select
            id={`${id}-category`}
            value={category}
            onChange={(e) => setCategory(e.target.value as DocumentCategory)}
            className={SELECT_CLASS}
          >
            <option value="" disabled>
              —
            </option>
            {DOCUMENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {strings.documentCategories[c]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-source`}>{t.upload.source}</Label>
          <select
            id={`${id}-source`}
            value={source}
            onChange={(e) => setSource(e.target.value as DocumentSource)}
            className={SELECT_CLASS}
          >
            {DOCUMENT_SOURCES.map((s) => (
              <option key={s} value={s}>
                {t.sources[s]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!file || !category || upload.isPending}>
          {upload.isPending ? t.upload.submitting : t.upload.submit}
        </Button>
        {upload.isSuccess && (
          <span role="status" className="text-sm text-muted-foreground">
            {t.upload.done}
          </span>
        )}
        {upload.isError && (
          <span role="alert" className="text-sm text-destructive">
            {t.upload.errors[errorCode ?? ''] ?? t.upload.errors.default}
          </span>
        )}
      </div>
    </form>
  );
}

/** Staff decision that readiness trusts: verified clears every doubt, rejected counts as missing. */
function ReviewSection({
  document: d,
  canReview,
}: {
  document: PatientDocument;
  canReview: boolean;
}) {
  const id = useId();
  const queryClient = useQueryClient();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const onDone = () => {
    setRejecting(false);
    setReason('');
    void queryClient.invalidateQueries({ queryKey: ['documents', { patientId: d.patientId }] });
    void queryClient.invalidateQueries({ queryKey: ['readiness'] });
  };
  const verify = useMutation({ mutationFn: () => documentsApi.verify(d.id), onSuccess: onDone });
  const reject = useMutation({
    mutationFn: () => documentsApi.reject(d.id, reason.trim()),
    onSuccess: onDone,
  });
  const pending = verify.isPending || reject.isPending;

  return (
    <section aria-labelledby={`review-${d.id}`} className="space-y-3">
      <h3 id={`review-${d.id}`} className="text-base font-semibold">
        {t.review.title}
      </h3>
      {d.status === 'REJECTED' && d.reviewNote && (
        <p className="text-sm text-destructive">{t.review.rejectedBecause(d.reviewNote)}</p>
      )}
      {d.reviewedAt && (
        <p className="text-xs text-muted-foreground">
          {t.review.reviewedOn(formatDateTime(d.reviewedAt))}
        </p>
      )}
      {canReview && (
        <>
          <p className="text-sm text-muted-foreground">{t.review.hint}</p>
          {rejecting ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (reason.trim()) reject.mutate();
              }}
              className="space-y-2"
            >
              <Label htmlFor={`${id}-reason`}>{t.review.reason}</Label>
              <Input
                id={`${id}-reason`}
                value={reason}
                maxLength={500}
                onChange={(e) => setReason(e.target.value)}
              />
              <div className="flex flex-wrap gap-3">
                <Button type="submit" disabled={!reason.trim() || pending}>
                  {t.review.confirmReject}
                </Button>
                <Button type="button" variant="outline" onClick={() => setRejecting(false)}>
                  {t.review.cancel}
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap gap-3">
              {d.status !== 'VERIFIED' && (
                <Button type="button" disabled={pending} onClick={() => verify.mutate()}>
                  {t.review.verify}
                </Button>
              )}
              {d.status !== 'REJECTED' && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  onClick={() => setRejecting(true)}
                >
                  {t.review.reject}
                </Button>
              )}
            </div>
          )}
          {(verify.isError || reject.isError) && (
            <p role="alert" className="text-sm text-destructive">
              {t.review.error}
            </p>
          )}
        </>
      )}
    </section>
  );
}

type Draft = Record<MetadataFieldKey, string>;

const toDraft = (fields: MetadataFields): Draft =>
  Object.fromEntries(METADATA_FIELDS.map((k) => [k, fields[k] ?? ''])) as Draft;

function MetadataForm({ documentId, saved }: { documentId: string; saved: DocumentMetadata }) {
  const id = useId();
  const queryClient = useQueryClient();
  const original = toDraft(saved.fields);
  const [draft, setDraft] = useState<Draft>(original);
  const [justSaved, setJustSaved] = useState(false);

  // Only the fields that differ are sent; an empty value clears the field.
  const changed = METADATA_FIELDS.filter((k) => draft[k].trim() !== original[k]);
  const save = useMutation({
    mutationFn: () =>
      documentsApi.updateMetadata(documentId, {
        fields: Object.fromEntries(changed.map((k) => [k, draft[k].trim() || null])),
      }),
    onSuccess: (updated) => {
      setJustSaved(true);
      queryClient.setQueryData(['document-metadata', documentId], updated);
    },
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (changed.length > 0) save.mutate();
  };

  return (
    <form aria-label={t.metadataTitle} onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {METADATA_FIELDS.map((key) => (
          <div key={key} className="space-y-2">
            <Label htmlFor={`${id}-${key}`}>{t.fields[key]}</Label>
            <Input
              id={`${id}-${key}`}
              type={DATE_FIELDS.has(key) ? 'date' : 'text'}
              value={draft[key]}
              maxLength={MAX_LENGTH}
              onChange={(e) => {
                setJustSaved(false);
                setDraft((d) => ({ ...d, [key]: e.target.value }));
              }}
            />
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {saved.updatedAt
          ? t.lastEdit(saved.updatedByName, formatDateTime(saved.updatedAt))
          : t.neverEdited}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={changed.length === 0 || save.isPending}>
          {save.isPending ? t.saving : t.save}
        </Button>
        {justSaved && changed.length === 0 && (
          <span role="status" className="text-sm text-muted-foreground">
            {t.saved}
          </span>
        )}
        {save.isError && (
          <span role="alert" className="text-sm text-destructive">
            {t.saveError}
          </span>
        )}
      </div>
    </form>
  );
}
