import { IsOptional, IsString } from 'class-validator';
import { IsAllowedSocialLinks, SocialLinks } from './is-allowed-social-links.decorator';

export class UpdateProfileDto {

    @IsOptional()
    @IsString()
    first_name?: string;
    
    @IsOptional()
    @IsString()
    last_name?: string;

    @IsOptional()
    @IsString()
    bio?: string;

    @IsOptional()
    @IsAllowedSocialLinks()
    social_links?: SocialLinks;
}
