import {act,fireEvent,render,screen,cleanup} from '@testing-library/react';
import {afterEach,it,expect,vi} from 'vitest';
import {apiClient} from '@/services/apiClient';
import {useAuthStore} from '@/store/useAuthStore';
import {WorkroomOwnerPairing} from './WorkroomOwnerPairing';

const state=useAuthStore.getState();
afterEach(()=>{cleanup();vi.useRealTimers();vi.restoreAllMocks();useAuthStore.setState(state);});
for(const lost of [true,false]) it('finishes once after Discord confirmation, lost response: '+lost,async()=>{
  vi.useFakeTimers();
  useAuthStore.setState({isDemoMode:false,user:{id:'fixture'} as never});
  const transactionId='9d90d45c-1b97-4720-8ca1-0c22ed083899';
  const post=vi.spyOn(apiClient,'post').mockResolvedValueOnce({
    transactionId,phrase:'0123-4567-89ab-cdef',scopeLabel:'Private Workroom pilot',
    expiresAt:new Date(Date.now()+60000).toISOString(),
  }).mockResolvedValueOnce({confirmed:false}).mockResolvedValueOnce({confirmed:true});
  if(lost) post.mockRejectedValueOnce(new Error()); else post.mockResolvedValueOnce({paired:true});
  render(<WorkroomOwnerPairing/>);
  await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Link Discord account'}));});
  await act(async()=>{await vi.advanceTimersByTimeAsync(1500);});
  expect(post.mock.calls.map(c=>c[0].split('/').pop())).toEqual(['start','confirmation']);
  await act(async()=>{await vi.advanceTimersByTimeAsync(65000);});
  expect(post.mock.calls.map(c=>c[0].split('/').pop())).toEqual(['start','confirmation','confirmation','complete']);
  expect(post.mock.calls[3][1]).toEqual({action:'complete_owner_pairing',transactionId});
  expect(screen.getByRole('status')).toHaveTextContent(lost?/result unknown/:/Owner paired/);
  expect(screen.queryByText('0123-4567-89ab-cdef')).toBeNull();
});

for (const change of ['expiry','sign-out','account switch']) it('ignores late confirmation after '+change, async()=>{
  vi.useFakeTimers();
  useAuthStore.setState({isDemoMode:false,user:{id:'fixture'} as never});
  const transactionId='9d90d45c-1b97-4720-8ca1-0c22ed083899';
  let release!: (answer:{confirmed:boolean})=>void;
  const delayed=new Promise<{confirmed:boolean}>(resolve=>{release=resolve;});
  const post=vi.spyOn(apiClient,'post').mockResolvedValueOnce({
    transactionId,phrase:'0123-4567-89ab-cdef',scopeLabel:'Private Workroom pilot',
    expiresAt:new Date(Date.now()+5000).toISOString(),
  }).mockReturnValueOnce(delayed);
  render(<WorkroomOwnerPairing/>);
  await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Link Discord account'}));});
  await act(async()=>{await vi.advanceTimersByTimeAsync(1100);});
  expect(post.mock.calls[1][1]).toEqual({transactionId});
  const signal=post.mock.calls[1][3] as AbortSignal;
  expect(signal.aborted).toBe(false);
  if(change==='expiry') await act(async()=>{await vi.advanceTimersByTimeAsync(4000);});
  else act(()=>useAuthStore.setState({user:(change==='sign-out'?null:{id:'different'}) as never}));
  expect(signal.aborted).toBe(true);
  await act(async()=>{release({confirmed:true});await vi.advanceTimersByTimeAsync(10000);});
  expect(post.mock.calls.map(c=>c[0].split('/').pop())).toEqual(['start','confirmation']);
  expect(screen.queryByText('0123-4567-89ab-cdef')).toBeNull();
});
