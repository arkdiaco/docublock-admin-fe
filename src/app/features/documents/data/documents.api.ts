import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map, type Observable } from 'rxjs';
import { SILENT_ERRORS } from '../../../core/http/http.interceptors';
import { exportedFileOf, type ExportedFile } from '../../../shared/http/exported-file';
import { toParams } from '../../../shared/http/query-params';
import type {
  BlockchainRegistration,
  BulkRegenerationResult,
  ClosingFileRef,
  DocumentIssues,
  DocumentReturn,
  DocumentReturnOutcome,
  DocumentsPage,
  DocumentsQuery,
  DocumentTrace,
  InvitationOutcome,
  LinksRevocationOutcome,
  PlatformDocumentDetail,
  RawDocument,
  RawSigner,
  ReactivationChoice,
  ReactivationOutcome,
  SignerAddition,
  SignerAdditionOutcome,
  SignerCandidate,
  SignerChange,
  SignerChangeOutcome,
  SignerFileKind,
  SignerRemovalOutcome,
  ReopenOutcome,
  TurnFixOutcome,
  VersionFileReplaced,
} from './documents.models';
import type {
  ApplyManyOutcome,
  ApplyOutcome,
  StuckSignaturePage,
  StuckSignatureQuery,
  StuckSignatureRef,
} from './stuck-signatures';

const BASE = '/platform/documents';

const silent = (): HttpContext => new HttpContext().set(SILENT_ERRORS, true);

@Injectable({ providedIn: 'root' })
export class DocumentsApi {
  private readonly http = inject(HttpClient);

  list(query: DocumentsQuery): Observable<DocumentsPage> {
    return this.http.get<DocumentsPage>(BASE, { params: toParams(query) });
  }

  issues(): Observable<DocumentIssues> {
    return this.http.get<DocumentIssues>(`${BASE}/issues`);
  }

  stuckSignatures(query: StuckSignatureQuery): Observable<StuckSignaturePage> {
    return this.http.get<StuckSignaturePage>(`${BASE}/stuck-signatures`, {
      params: toParams({ ...query }),
    });
  }

  applySignature(id: string, identityId: string, reason: string): Observable<ApplyOutcome> {
    return this.http.post<ApplyOutcome>(
      `${BASE}/${id}/signers/${identityId}/apply-signature`,
      { reason },
      { context: silent() },
    );
  }

  applyStuckSignatures(items: StuckSignatureRef[], reason: string): Observable<ApplyManyOutcome> {
    return this.http.post<ApplyManyOutcome>(
      `${BASE}/stuck-signatures/apply`,
      { items, reason },
      { context: silent() },
    );
  }

  detail(id: string): Observable<PlatformDocumentDetail> {
    return this.http.get<PlatformDocumentDetail>(`${BASE}/${id}`, { context: silent() });
  }

  trace(id: string): Observable<DocumentTrace> {
    return this.http.get<DocumentTrace>(`${BASE}/${id}/traceability`, { context: silent() });
  }

  versionFile(id: string, versionId: string): Observable<Blob> {
    return this.http.get(`${BASE}/${id}/versions/${versionId}/file`, {
      responseType: 'blob',
      context: silent(),
    });
  }

  raw(id: string): Observable<RawDocument> {
    return this.http.get<RawDocument>(`${BASE}/${id}/raw`, { context: silent() });
  }

  certificateFile(id: string): Observable<Blob> {
    return this.http.get(`${BASE}/${id}/certificate/file`, {
      responseType: 'blob',
      context: silent(),
    });
  }

  previousClosingFile(id: string, { index, file }: ClosingFileRef): Observable<Blob> {
    return this.http.get(`${BASE}/${id}/previous-closings/${index}/${file}`, {
      responseType: 'blob',
      context: silent(),
    });
  }

  attachmentFile(id: string, index: number): Observable<Blob> {
    return this.http.get(`${BASE}/${id}/attachments/${index}/file`, {
      responseType: 'blob',
      context: silent(),
    });
  }

  signerRaw(id: string, identityId: string): Observable<RawSigner> {
    return this.http.get<RawSigner>(`${BASE}/${id}/signers/${identityId}/raw`, {
      context: silent(),
    });
  }

  removedSignerCopy(id: string, identityId: string): Observable<RawSigner> {
    return this.http.get<RawSigner>(`${BASE}/${id}/signers/${identityId}/removed-copy`, {
      context: silent(),
    });
  }

  signerFile(
    id: string,
    identityId: string,
    kind: SignerFileKind,
    history?: number,
  ): Observable<Blob> {
    return this.http.get(`${BASE}/${id}/signers/${identityId}/files/${kind}`, {
      params: toParams({ history }),
      responseType: 'blob',
      context: silent(),
    });
  }

  signerAttachmentFile(id: string, identityId: string, index: number): Observable<Blob> {
    return this.http.get(`${BASE}/${id}/signers/${identityId}/attachments/${index}/file`, {
      responseType: 'blob',
      context: silent(),
    });
  }

  signerReport(id: string, identityId: string): Observable<Blob> {
    return this.http.get(`${BASE}/${id}/signers/${identityId}/validation-report`, {
      responseType: 'blob',
      context: silent(),
    });
  }

  bundle(id: string): Observable<ExportedFile> {
    return this.http
      .get(`${BASE}/${id}/bundle`, { responseType: 'blob', observe: 'response', context: silent() })
      .pipe(map((response) => exportedFileOf(response, 'expediente.zip')));
  }

  filingCertificate(id: string): Observable<ExportedFile> {
    return this.http
      .get(`${BASE}/${id}/filing-certificate`, {
        responseType: 'blob',
        observe: 'response',
        context: silent(),
      })
      .pipe(map((response) => exportedFileOf(response, 'constancia-radicacion.pdf')));
  }

  finalize(id: string, reason: string): Observable<unknown> {
    return this.http.post(`${BASE}/${id}/finalize`, { reason }, { context: silent() });
  }

  cancel(id: string, reason: string): Observable<unknown> {
    return this.http.post(`${BASE}/${id}/cancel`, { reason }, { context: silent() });
  }

  regenerate(id: string): Observable<unknown> {
    return this.http.post(`${BASE}/${id}/regenerate`, {}, { context: silent() });
  }

  registerBlockchain(id: string): Observable<BlockchainRegistration> {
    return this.http.post<BlockchainRegistration>(
      `${BASE}/${id}/register-blockchain`,
      {},
      { context: silent() },
    );
  }

  unblock(id: string, identityId: string, reason: string): Observable<unknown> {
    return this.http.post(
      `${BASE}/${id}/signers/${identityId}/unblock`,
      { reason },
      { context: silent() },
    );
  }

  reactivateValidations(
    id: string,
    identityId: string,
    scope: ReactivationChoice,
    reason: string,
  ): Observable<ReactivationOutcome> {
    return this.http.post<ReactivationOutcome>(
      `${BASE}/${id}/signers/${identityId}/reactivate-validations`,
      { reason, scope },
      { context: silent() },
    );
  }

  changeSigner(
    id: string,
    identityId: string,
    change: SignerChange,
    reason: string,
  ): Observable<SignerChangeOutcome> {
    return this.http.patch<SignerChangeOutcome>(
      `${BASE}/${id}/signers/${identityId}`,
      { reason, ...change },
      { context: silent() },
    );
  }

  signerCandidates(organization: string, search: string): Observable<SignerCandidate[]> {
    return this.http.get<SignerCandidate[]>(`${BASE}/signer-candidates`, {
      params: toParams({ organization, search }),
      context: silent(),
    });
  }

  addSigner(id: string, addition: SignerAddition): Observable<SignerAdditionOutcome> {
    return this.http.post<SignerAdditionOutcome>(`${BASE}/${id}/signers`, addition, {
      context: silent(),
    });
  }

  returnToSigning(id: string, change: DocumentReturn): Observable<DocumentReturnOutcome> {
    return this.http.post<DocumentReturnOutcome>(`${BASE}/${id}/return`, change, {
      context: silent(),
    });
  }

  removeSigner(
    id: string,
    identityId: string,
    reason: string,
    notify: boolean,
  ): Observable<SignerRemovalOutcome> {
    return this.http.post<SignerRemovalOutcome>(
      `${BASE}/${id}/signers/${identityId}/remove`,
      { reason, notify },
      { context: silent() },
    );
  }

  revokeLinks(id: string, identityId: string, reason: string): Observable<LinksRevocationOutcome> {
    return this.http.post<LinksRevocationOutcome>(
      `${BASE}/${id}/signers/${identityId}/revoke-links`,
      { reason },
      { context: silent() },
    );
  }

  reopen(id: string, reason: string, resend: boolean): Observable<ReopenOutcome> {
    return this.http.post<ReopenOutcome>(
      `${BASE}/${id}/reopen`,
      { reason, resend },
      { context: silent() },
    );
  }

  fixTurn(id: string, reason: string, notify: boolean): Observable<TurnFixOutcome> {
    return this.http.post<TurnFixOutcome>(
      `${BASE}/${id}/turn/fix`,
      { reason, notify },
      { context: silent() },
    );
  }

  resend(id: string, identityId: string): Observable<InvitationOutcome> {
    return this.http.post<InvitationOutcome>(
      `${BASE}/${id}/signers/${identityId}/resend`,
      {},
      { context: silent() },
    );
  }

  detach(id: string, versionId: string, reason: string): Observable<unknown> {
    return this.http.post(
      `${BASE}/${id}/versions/${versionId}/detach`,
      { reason },
      { context: silent() },
    );
  }

  replaceVersionFile(
    id: string,
    versionId: string,
    file: File,
    reason: string,
  ): Observable<VersionFileReplaced> {
    const body = new FormData();
    body.set('file', file, file.name);
    body.set('reason', reason);
    return this.http.post<VersionFileReplaced>(`${BASE}/${id}/versions/${versionId}/file`, body, {
      context: silent(),
    });
  }

  regenerateBulk(ids: string[]): Observable<BulkRegenerationResult> {
    return this.http.post<BulkRegenerationResult>(
      `${BASE}/regenerate`,
      { ids },
      { context: silent() },
    );
  }
}
