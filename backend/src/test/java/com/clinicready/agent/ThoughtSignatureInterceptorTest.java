package com.clinicready.agent;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class ThoughtSignatureInterceptorTest {

    private static final String GEMINI = "https://" + ThoughtSignatureInterceptor.GEMINI_HOST + "/chat";
    private static final String OTHER = "https://model.test/chat";
    /** As Gemini answers parallel calls: only the first one is signed. */
    private static final String ANSWER = """
            {"choices":[{"message":{"tool_calls":[
              {"id":"c1","extra_content":{"google":{"thought_signature":"sig-1"}},"function":{"name":"a"}},
              {"id":"c2","function":{"name":"b"}}]}}]}""";
    private static final String FOLLOW_UP = """
            {"messages":[{"role":"user","content":"hi"},{"role":"assistant","tool_calls":[
              {"id":"c1","function":{"name":"a"}},{"id":"c2","function":{"name":"b"}}]}]}""";

    private MockRestServiceServer server;
    private RestClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().requestInterceptor(new ThoughtSignatureInterceptor());
        server = MockRestServiceServer.bindTo(builder).bufferContent().build();
        client = builder.build();
    }

    @Test
    void theSignatureGoesBackOnTheCallItCameWithAndTheCallerStillReadsTheAnswer() {
        server.expect(requestTo(GEMINI)).andRespond(withSuccess(ANSWER, MediaType.APPLICATION_JSON));
        server.expect(requestTo(GEMINI))
                .andExpect(jsonPath("$.messages[1].tool_calls[0].extra_content.google.thought_signature").value("sig-1"))
                .andExpect(jsonPath("$.messages[1].tool_calls[1].extra_content").doesNotExist())
                .andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));
        assertThat(post(GEMINI, "{}")).isEqualTo(ANSWER);
        post(GEMINI, FOLLOW_UP);
        server.verify();
    }

    @Test
    void otherProvidersNeverReceiveIt() {
        server.expect(requestTo(GEMINI)).andRespond(withSuccess(ANSWER, MediaType.APPLICATION_JSON));
        server.expect(requestTo(OTHER)).andExpect(content().string(FOLLOW_UP))
                .andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));
        post(GEMINI, "{}");
        post(OTHER, FOLLOW_UP);
        server.verify();
    }

    @Test
    void anAnswerThatIsNotJsonIsLeftToTheCaller() {
        server.expect(requestTo(GEMINI)).andRespond(withSuccess("<html>", MediaType.TEXT_HTML));
        assertThat(post(GEMINI, "{}")).isEqualTo("<html>");
    }

    private String post(String url, String body) {
        return client.post().uri(url).contentType(MediaType.APPLICATION_JSON).body(body).retrieve().body(String.class);
    }
}
