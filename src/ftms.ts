/**
 * Compatibility facade for the FTMS telemetry domain and its terminal
 * formatting. New code should import from domain/telemetry and format/.
 */
import { FTMS_PROTOCOL } from './config/protocol.config';

export * from './domain/telemetry/types';
export * from './domain/telemetry/decoder';
export * from './domain/telemetry/merge';
export * from './format/duration';
export * from './format/bike-state';

export const FTMS_SERVICE_UUID = FTMS_PROTOCOL.serviceUuid16;
export const INDOOR_BIKE_DATA_UUID = FTMS_PROTOCOL.indoorBikeDataUuid16;
