import { OTRoomStatus, OTRoomType } from "./ot.model";

export interface PaginationQuery {
  page?: string | number;
  limit?: string | number;
  search?: string;
  status?: string;
  roomType?: string;
}

export interface CreateOTRoomInput {
  roomNumber: string;
  roomName: string;
  floor?: string;
  roomType?: OTRoomType;
  equipment?: string[];
  notes?: string;
}

export interface UpdateOTRoomInput {
  roomNumber?: string;
  roomName?: string;
  floor?: string;
  roomType?: OTRoomType;
  equipment?: string[];
  notes?: string;
}

export interface UpdateOTRoomStatusInput {
  status: OTRoomStatus;
}
