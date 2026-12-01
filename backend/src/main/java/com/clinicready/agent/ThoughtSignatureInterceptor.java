package com.clinicready.agent;

import java.io.IOException;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.http.HttpRequest;
import org.springframework.http.client.ClientHttpRequestExecution;
import org.springframework.http.client.ClientHttpRequestInterceptor;
import org.springframework.http.client.ClientHttpResponse;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;

/**
 * Gemini 3 refuses a conversation whose tool calls come back without the {@code extra_content} (thought signature)
 * it issued them with, and Spring AI's OpenAI client drops that field. This remembers it by tool call id and puts
 * it back. Requests to any other host pass through untouched. Needs a re-readable response body.
 */
class ThoughtSignatureInterceptor implements ClientHttpRequestInterceptor {

    static final String GEMINI_HOST = "generativelanguage.googleapis.com";

    private static final String FIELD = "extra_content";
    // shortcut: in memory, so only for runs that stay in one process; store it with the run if runs ever resume elsewhere.
    private static final int MAX_REMEMBERED = 1000;

    private final ObjectMapper json = new ObjectMapper();
    private final Map<String, JsonNode> byCallId = Collections.synchronizedMap(new LinkedHashMap<>() {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, JsonNode> eldest) {
            return size() > MAX_REMEMBERED;
        }
    });

    @Override
    public ClientHttpResponse intercept(HttpRequest request, byte[] body, ClientHttpRequestExecution execution)
            throws IOException {
        if (!GEMINI_HOST.equals(request.getURI().getHost())) {
            return execution.execute(request, body);
        }
        ClientHttpResponse response = execution.execute(request, restore(body));
        if (response.getStatusCode().is2xxSuccessful()) {
            remember(response);
        }
        return response;
    }

    private byte[] restore(byte[] body) throws IOException {
        JsonNode root;
        try {
            root = json.readTree(body);
        } catch (JsonProcessingException e) {
            return body;
        }
        boolean changed = false;
        for (JsonNode message : root.path("messages")) {
            for (JsonNode call : message.path("tool_calls")) {
                JsonNode extra = byCallId.get(call.path("id").asText());
                if (extra != null && call instanceof ObjectNode node) {
                    node.set(FIELD, extra);
                    changed = true;
                }
            }
        }
        return changed ? json.writeValueAsBytes(root) : body;
    }

    private void remember(ClientHttpResponse response) throws IOException {
        JsonNode root;
        try {
            root = json.readTree(response.getBody());
        } catch (JsonProcessingException e) {
            return; // not JSON: the caller reports it
        }
        for (JsonNode choice : root.path("choices")) {
            for (JsonNode call : choice.path("message").path("tool_calls")) {
                if (call.hasNonNull("id") && call.hasNonNull(FIELD)) {
                    byCallId.put(call.get("id").asText(), call.get(FIELD));
                }
            }
        }
    }
}
