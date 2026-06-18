import { useState } from "react";
import { useLocation } from "wouter";
import { useToast } from "./use-toast";
import { useAuth } from "../lib/auth-context";
import { supabase } from "../lib/supabase";
import { SupabaseSearchRepository } from "../data/search-repository";
import { ExecuteSearchUseCase } from "../domain/usecases/execute-search";
import type { CreateSearchPayload } from "../domain/models/search";

// Initialize repository and usecase
const searchRepository = new SupabaseSearchRepository();
const executeSearchUseCase = new ExecuteSearchUseCase(searchRepository);

export interface SearchParams {
  file: File;
  surfSpotId: string;
  capturedAt: string;
  timeFrom: string;
  timeTo: string;
  topColour?: string;
  bottomColour?: string;
  hair?: string;
  gender?: string;
  stance?: string;
  boardType?: string;
}

export function getHourValue(timeStr: string): number {
  if (timeStr === "Any") return -1;
  const match = timeStr.match(/^(\d+)(am|pm)$/);
  if (!match) return -1;
  let hour = parseInt(match[1], 10);
  const ampm = match[2];
  if (ampm === "pm" && hour !== 12) hour += 12;
  if (ampm === "am" && hour === 12) hour = 0;
  return hour;
}

export function convertToDbTime(timeStr: string): string | null {
  if (timeStr === "Any") return null;
  const hour = getHourValue(timeStr);
  if (hour === -1) return null;
  return `${hour.toString().padStart(2, "0")}:00:00`;
}

export function useSearch() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { user } = useAuth();
  const [isPending, setIsPending] = useState(false);

  const executeSearch = async (params: SearchParams) => {
    const { file, ...rest } = params;

    // Validate time range
    const fromHour = getHourValue(params.timeFrom);
    const toHour = getHourValue(params.timeTo);
    if (fromHour !== -1 && toHour !== -1 && fromHour >= toHour) {
      toast({
        title: "Invalid time range",
        description: "The FROM time must be strictly before the TO time.",
        variant: "destructive",
      });
      return;
    }

    setIsPending(true);

    try {
      // 1. Ensure user is "signed in" (anon or otherwise) to have a UID for storage paths
      let currentUser = user;
      if (!currentUser) {
        const { data: { user: anonUser }, error: anonError } = await supabase.auth.signInAnonymously();
        if (anonError) throw anonError;
        currentUser = anonUser;
      }

      if (!currentUser) {
        throw new Error("Could not initialize session");
      }

      const payloadMetadata: Omit<CreateSearchPayload, "uploaderId" | "storagePath"> = {
        mediaType: "photo",
        surfSpotId: params.surfSpotId,
        capturedAt: params.capturedAt,
        captureTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        timeFrom: convertToDbTime(params.timeFrom),
        timeTo: convertToDbTime(params.timeTo),
        topColour: params.topColour || null,
        bottomColour: params.bottomColour || null,
        hair: params.hair || null,
        gender: params.gender || null,
        stance: params.stance || null,
        surfboardType: params.boardType || null,
      };

      const result = await executeSearchUseCase.execute(currentUser.id, file, payloadMetadata);

      navigate(`/search/${result.id}`);
    } catch (err: any) {
      console.error(err);
      toast({
        title: "Search failed",
        description: err.message || "Could not process your search. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsPending(false);
    }
  };

  return {
    executeSearch,
    isPending,
  };
}
