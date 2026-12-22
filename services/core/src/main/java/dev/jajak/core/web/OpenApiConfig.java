package dev.jajak.core.web;

import com.fasterxml.jackson.databind.JsonNode;
import io.swagger.v3.oas.models.media.ObjectSchema;
import io.swagger.v3.oas.models.media.Schema;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springdoc.core.utils.SpringDocUtils;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
class OpenApiConfig {
    static {
        // Survey content and answers pass through as they are; packages/survey-schema describes them.
        SpringDocUtils.getConfig().replaceWithSchema(JsonNode.class, new ObjectSchema().additionalProperties(true));
    }

    /** Every field is always sent, so the generated client shouldn't treat them as optional. */
    @Bean
    OpenApiCustomizer allFieldsRequired() {
        return api -> {
            // The address of whichever machine generated the file.
            api.setServers(List.of());
            for (Schema<?> schema : api.getComponents().getSchemas().values()) {
                @SuppressWarnings("rawtypes")
                Map<String, Schema> properties = schema.getProperties();
                if (properties != null) schema.setRequired(new ArrayList<>(properties.keySet()));
            }
        };
    }
}
