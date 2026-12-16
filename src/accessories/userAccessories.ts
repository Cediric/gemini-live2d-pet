export const USER_ACCESSORY_PART_PREFIX = 'user_acc_';

export function isUserAccessoryPartId(partId: string): boolean {
  return partId.startsWith(USER_ACCESSORY_PART_PREFIX);
}
