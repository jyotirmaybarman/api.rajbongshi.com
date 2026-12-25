import {
  registerDecorator,
  ValidationOptions,
  ValidationArguments
} from 'class-validator';

export const SOCIAL_PLATFORMS = [
  'youtube',
  'facebook',
  'spotify',
  'soundcloud',
  'instagram',
  'apple_music', // or 'applemusic' to match your preference
  'x', // for Twitter/X
] as const;

export type SocialPlatform = typeof SOCIAL_PLATFORMS[number];

export type SocialLinks = Partial<Record<SocialPlatform, string>>;

export function IsAllowedSocialLinks(validationOptions?: ValidationOptions) {
  return function (object: Object, propertyName: string) {
    registerDecorator({
      name: 'isAllowedSocialLinks',
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      validator: {
        validate(value: any, _args: ValidationArguments) {
          if (
            typeof value !== 'object' ||
            value === null ||
            Array.isArray(value)
          ) {
            return false;
          }
          const allowed = new Set(SOCIAL_PLATFORMS);
          return Object.keys(value).every(
            key =>
              allowed.has(key as SocialPlatform) &&
              typeof value[key] === 'string' &&
              value[key].length > 0
          );
        },
        defaultMessage() {
          return '$property may only contain links for: ' + SOCIAL_PLATFORMS.join(', ');
        }
      }
    });
  };
}
