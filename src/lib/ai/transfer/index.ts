/**
 * Indice delle esportazioni del modulo trasferimento PSC.
 */

export { PscTransferService } from "./psc-transfer";
export type {
  TransferResult,
  TransferStatus,
  TransferConflict,
  PscTransferConfig,
  DEFAULT_PSC_TRANSFER_CONFIG,
  TransferableProposalType,
  TransferableProposal,
  ParentChildRelation,
} from "./transfer-types";
export {
  DSF2_TYPE_CODES,
  PROPOSAL_SECTIONS,
  SUPPORTED_RELATIONS,
  VERIFIED_TRANSFERABLE_TYPES,
} from "./transfer-types";
