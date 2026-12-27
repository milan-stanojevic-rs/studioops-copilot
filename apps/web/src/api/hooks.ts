import {
  DashboardMetrics,
  type EditExtractionInput,
  ExtractionRun,
  HealthResponse,
  ListAuditResponse,
  ListExtractionsResponse,
  ListTitlesResponse,
  ResetDemoResponse,
  TitleDetail,
  type UpdateTitleInput,
} from '@studioops/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { request } from './client';

export const useHealth = () =>
  useQuery({ queryKey: ['health'], queryFn: ({ signal }) => request('GET', '/health', HealthResponse, undefined, signal) });

export const useTitles = () =>
  useQuery({ queryKey: ['titles'], queryFn: ({ signal }) => request('GET', '/titles', ListTitlesResponse, undefined, signal) });

export const useTitle = (id: string) =>
  useQuery({
    queryKey: ['titles', id],
    queryFn: ({ signal }) => request('GET', `/titles/${id}`, TitleDetail, undefined, signal),
  });

export const useMetrics = () =>
  useQuery({ queryKey: ['metrics'], queryFn: ({ signal }) => request('GET', '/metrics', DashboardMetrics, undefined, signal) });

export const useExtractions = () =>
  useQuery({
    queryKey: ['extractions'],
    queryFn: ({ signal }) => request('GET', '/extractions', ListExtractionsResponse, undefined, signal),
  });

export const useExtraction = (id: string) =>
  useQuery({
    queryKey: ['extractions', id],
    queryFn: ({ signal }) => request('GET', `/extractions/${id}`, ExtractionRun, undefined, signal),
  });

export const useAudit = () =>
  useInfiniteQuery({
    queryKey: ['audit'],
    initialPageParam: null as number | null,
    queryFn: ({ pageParam, signal }) =>
      request('GET', `/audit?limit=30${pageParam ? `&cursor=${pageParam}` : ''}`, ListAuditResponse, undefined, signal),
    getNextPageParam: (page) => page.nextCursor,
  });

// Every write can change readiness, KPIs and the audit log, so all of them refresh.
function useWrite<Input, Output>(mutationFn: (input: Input) => Promise<Output>) {
  const client = useQueryClient();
  return useMutation({ mutationFn, onSettled: () => void client.invalidateQueries() });
}

export const useUpdateTitle = (id: string) =>
  useWrite((input: UpdateTitleInput) => request('PATCH', `/titles/${id}`, TitleDetail, input));

export const useResolveBlocker = () =>
  useWrite((id: string) => request('POST', `/blockers/${id}/resolve`, TitleDetail));

export const useCreateExtraction = () =>
  useWrite((brief: string) => request('POST', '/extractions', ExtractionRun, { brief }));

export const useEditExtraction = (id: string) =>
  useWrite((input: EditExtractionInput) => request('PATCH', `/extractions/${id}`, ExtractionRun, input));

export const useApproveExtraction = (id: string) =>
  useWrite(() => request('POST', `/extractions/${id}/approve`, TitleDetail));

export const useRejectExtraction = (id: string) =>
  useWrite((reason: string) => request('POST', `/extractions/${id}/reject`, ExtractionRun, { reason }));

export const useResetDemo = () => useWrite(() => request('POST', '/demo/reset', ResetDemoResponse));
