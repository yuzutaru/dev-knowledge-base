import type { PhotographerMediaRepository } from "../../data/photographer-media-repository";
import type {
  PhotographerSessionRequest,
  PhotographerSessionResponse,
} from "@workspace/api-client-react";

export class CreatePhotographerSessionUseCase {
  constructor(private readonly repository: PhotographerMediaRepository) {}

  async execute(body: PhotographerSessionRequest): Promise<PhotographerSessionResponse> {
    return this.repository.createSession(body);
  }
}
