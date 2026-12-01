package com.clinicready.agent;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import org.junit.jupiter.api.Test;
import org.springframework.ai.retry.NonTransientAiException;
import org.springframework.ai.retry.TransientAiException;
import org.springframework.ai.retry.autoconfigure.SpringAiRetryAutoConfiguration;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.ApplicationContext;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.retry.support.RetryTemplate;
import org.springframework.test.web.client.ExpectedCount;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.ResponseErrorHandler;
import org.springframework.web.client.RestClient;

/** The {@code spring.ai.retry.*} settings in application.yml: a rate limit is retried, a bad request is not. */
class ModelRetryConfigTest {

    private static final String URL = "http://model.test/chat";

    /** The real settings, without the real waits. */
    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withInitializer(new ConfigDataApplicationContextInitializer())
            .withConfiguration(AutoConfigurations.of(SpringAiRetryAutoConfiguration.class))
            .withPropertyValues("spring.ai.retry.backoff.initial-interval=1ms",
                    "spring.ai.retry.backoff.max-interval=2ms");

    @Test
    void aRateLimitIsRetriedUntilTheModelAnswers() {
        runner.run(context -> {
            RestClient.Builder builder = RestClient.builder();
            MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
            server.expect(requestTo(URL)).andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS).body("slow down"));
            server.expect(requestTo(URL)).andRespond(withSuccess("ok", MediaType.TEXT_PLAIN));
            assertThat(call(context, builder)).isEqualTo("ok");
            server.verify();
        });
    }

    @Test
    void aLastingRateLimitGivesUpAfterFourAttempts() {
        runner.run(context -> {
            RestClient.Builder builder = RestClient.builder();
            MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
            server.expect(ExpectedCount.times(4), requestTo(URL))
                    .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS).body("slow down"));
            assertThatThrownBy(() -> call(context, builder)).isInstanceOf(TransientAiException.class);
            server.verify();
        });
    }

    @Test
    void aBadRequestIsNotRetried() {
        runner.run(context -> {
            RestClient.Builder builder = RestClient.builder();
            MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
            server.expect(ExpectedCount.once(), requestTo(URL))
                    .andRespond(withStatus(HttpStatus.BAD_REQUEST).body("no"));
            assertThatThrownBy(() -> call(context, builder)).isInstanceOf(NonTransientAiException.class);
            server.verify();
        });
    }

    private static String call(ApplicationContext context, RestClient.Builder builder) {
        RestClient client = builder.defaultStatusHandler(context.getBean(ResponseErrorHandler.class)).build();
        return context.getBean(RetryTemplate.class)
                .execute(attempt -> client.get().uri(URL).retrieve().body(String.class));
    }
}
