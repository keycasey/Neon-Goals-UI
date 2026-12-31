import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {apiClient} from '@/services/apiClient';
import {WorkroomPilotSettings} from './WorkroomPilotSettings';

vi.mock('@/store/useAuthStore',()=>({
  useAuthStore:(select:(s:{user:{id:string};isDemoMode:boolean})=>unknown)=>select({user:{id:'fixture-owner'},isDemoMode:false}),
}));
const endpoint='/team-access/projects/pilot';
afterEach(()=>{cleanup();vi.restoreAllMocks();});

it('uses setup only when the exact owner is eligible and keeps both actions explicit',async()=>{
  const get=vi.spyOn(apiClient,'get').mockResolvedValue({setupAvailable:true,teamPrepared:false});
  const post=vi.spyOn(apiClient,'post').mockResolvedValueOnce({teamPrepared:true})
    .mockRejectedValueOnce(new Error('Private lookup not yet ready')).mockResolvedValueOnce({workerPrepared:true});
  render(<WorkroomPilotSettings/>);
  const team=await screen.findByRole('button',{name:'Prepare Discord team'});
  expect(get).toHaveBeenCalledExactlyOnceWith(endpoint+'/setup-status');
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(team);
  const worker=await screen.findByRole('button',{name:'Prepare Discord worker'});
  expect(post).toHaveBeenNthCalledWith(1,endpoint+'/team',{action:'prepare_pilot_team'});
  expect(post).toHaveBeenCalledTimes(1);
  fireEvent.click(worker);
  await screen.findByText(/Wait for the operator/);
  fireEvent.click(worker);
  await screen.findByText('Worker prepared. No project access was granted.');
  expect(post).toHaveBeenNthCalledWith(2,endpoint+'/worker',{action:'prepare_pilot_worker'});
  expect(post).toHaveBeenNthCalledWith(3,endpoint+'/worker',{action:'prepare_pilot_worker'});
});

it('shows pairing instead of accepting setup data with unexpected account details',async()=>{
  vi.spyOn(apiClient,'get').mockResolvedValue({setupAvailable:true,teamPrepared:true,ownerId:'not-rendered'});
  const post=vi.spyOn(apiClient,'post');
  render(<WorkroomPilotSettings/>);
  await screen.findByRole('button',{name:'Link Discord account'});
  expect(screen.queryByRole('button',{name:'Prepare Discord worker'})).toBeNull();
  expect(screen.queryByText('not-rendered')).toBeNull();
  expect(post).not.toHaveBeenCalled();
});

it('keeps the idempotent team step available after a publication failure and reload',async()=>{
  vi.spyOn(apiClient,'get').mockResolvedValue({setupAvailable:true,teamPrepared:false});
  const post=vi.spyOn(apiClient,'post').mockRejectedValueOnce(new Error('Publication unavailable'))
    .mockResolvedValueOnce({teamPrepared:true});
  const first=render(<WorkroomPilotSettings/>);
  fireEvent.click(await screen.findByRole('button',{name:'Prepare Discord team'}));
  await screen.findByText(/Team setup was not verified/);
  expect(screen.queryByRole('button',{name:'Prepare Discord worker'})).toBeNull();
  first.unmount();
  render(<WorkroomPilotSettings/>);
  fireEvent.click(await screen.findByRole('button',{name:'Prepare Discord team'}));
  await screen.findByRole('button',{name:'Prepare Discord worker'});
  expect(post.mock.calls).toEqual([
    [endpoint+'/team',{action:'prepare_pilot_team'}],
    [endpoint+'/team',{action:'prepare_pilot_team'}],
  ]);
});
