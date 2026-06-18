-- Migration: Add ai_face_data to photographer_media and the setter function

alter table public.photographer_media add column if not exists ai_face_data jsonb;

create or replace function public.set_media_face_data(p_media_id uuid, p_face_data jsonb)
returns public.photographer_media language plpgsql security definer set search_path = public as $$
declare v_row public.photographer_media;
begin
  update public.photographer_media set ai_face_data = p_face_data where id = p_media_id returning * into v_row;
  if not found then raise exception 'media % not found', p_media_id using errcode = 'P0002'; end if;
  return v_row;
end;
$$;

revoke execute on function public.set_media_face_data(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.set_media_face_data(uuid, jsonb) to service_role;
